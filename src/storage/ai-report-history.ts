import type { SQLiteDatabase } from 'expo-sqlite';

import {
  AI_REPORT_HISTORY_LIMIT,
  isAiReportScope,
  parseAiReportEntry,
  parseStoredAiReport,
  type AiReportEntry,
  type AiReportScope,
  type StoredAiReport,
} from './ai-report-history-types';

export type { AiReportEntry, AiReportScope, StoredAiReport } from './ai-report-history-types';

const databaseName = 'myrabbit.ai-report-history.v1.db';
const databaseVersion = 1;
const createHistoryTable = `
  CREATE TABLE ai_report_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    connection_id TEXT NOT NULL,
    site_id TEXT NOT NULL,
    scope_hash TEXT NOT NULL,
    range_preset TEXT NOT NULL,
    period_start_ms INTEGER,
    period_end_ms INTEGER,
    time_zone TEXT NOT NULL,
    snapshot_at_ms INTEGER NOT NULL,
    generated_at_ms INTEGER NOT NULL,
    provider TEXT NOT NULL CHECK (provider IN ('ollama', 'openrouter', 'custom')),
    model_id TEXT NOT NULL,
    prompt_version INTEGER NOT NULL,
    text TEXT NOT NULL
  );
`;
const createHistoryIndex = `
  CREATE INDEX ai_report_history_scope_recency
    ON ai_report_history (connection_id, site_id, generated_at_ms DESC, id DESC);
`;

const migrateLegacyHistory = `
  INSERT INTO ai_report_history (
    id, connection_id, site_id, scope_hash, range_preset, period_start_ms, period_end_ms, time_zone,
    snapshot_at_ms, generated_at_ms, provider, model_id, prompt_version, text
  )
  SELECT id, connection_id, site_id, scope_hash, range_preset, period_start_ms, period_end_ms, time_zone,
    snapshot_at_ms, generated_at_ms, provider, model_id, prompt_version, text
  FROM ai_report_history_legacy;
  DELETE FROM sqlite_sequence WHERE name = 'ai_report_history';
  UPDATE sqlite_sequence SET name = 'ai_report_history' WHERE name = 'ai_report_history_legacy';
  DROP TABLE ai_report_history_legacy;
`;

const listRecent = `
  SELECT id, connection_id AS connectionId, site_id AS siteId, scope_hash AS scopeHash, range_preset AS rangePreset,
    period_start_ms AS periodStartMs, period_end_ms AS periodEndMs, time_zone AS timeZone, snapshot_at_ms AS snapshotAtMs,
    generated_at_ms AS generatedAt, provider, model_id AS modelId, prompt_version AS promptVersion, text
  FROM ai_report_history WHERE connection_id = ? AND site_id = ?
  ORDER BY generated_at_ms DESC, id DESC LIMIT ?
`;

const insertReport = `
  INSERT INTO ai_report_history (connection_id, site_id, scope_hash, range_preset, period_start_ms, period_end_ms,
    time_zone, snapshot_at_ms, generated_at_ms, provider, model_id, prompt_version, text)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

const pruneReports = `
  DELETE FROM ai_report_history WHERE connection_id = ? AND site_id = ? AND id NOT IN (
    SELECT id FROM ai_report_history WHERE connection_id = ? AND site_id = ?
    ORDER BY generated_at_ms DESC, id DESC LIMIT ?
  )
`;

const clearReports = 'DELETE FROM ai_report_history';

let databasePromise: Promise<SQLiteDatabase> | undefined;
let pendingMutation = Promise.resolve();
let revision = 0;
let needsClear = false;

async function initializeHistoryDatabase(database: SQLiteDatabase): Promise<void> {
  await database.execAsync('PRAGMA journal_mode = WAL');
  const version = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (version?.user_version === databaseVersion) return;
  if (version?.user_version !== 0) throw new Error('Unsupported AI report history database version.');

  await database.withExclusiveTransactionAsync(async transaction => {
    const legacy = await transaction.getFirstAsync(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'ai_report_history'",
    );
    if (legacy) await transaction.execAsync('ALTER TABLE ai_report_history RENAME TO ai_report_history_legacy');
    await transaction.execAsync(createHistoryTable);
    // Keep report IDs and the previous sequence so deleted IDs cannot be reused.
    if (legacy) await transaction.execAsync(migrateLegacyHistory);
    await transaction.execAsync(createHistoryIndex);
    await transaction.execAsync(`PRAGMA user_version = ${databaseVersion}`);
  });
}

async function openHistoryDatabase(): Promise<SQLiteDatabase> {
  const { openDatabaseAsync } = await import('expo-sqlite');
  const database = await openDatabaseAsync(databaseName);
  try {
    await initializeHistoryDatabase(database);
    return database;
  } catch (error) {
    await database.closeAsync().catch(() => {});
    throw error;
  }
}

function getHistoryDatabase(): Promise<SQLiteDatabase> {
  databasePromise ??= openHistoryDatabase().catch(error => {
    databasePromise = undefined;
    throw error;
  });
  return databasePromise;
}

function queueMutation<T>(action: () => Promise<T>): Promise<T> {
  const mutation = pendingMutation.then(action);
  pendingMutation = mutation.then(() => {}, () => {});
  return mutation;
}

function verifyRevision(startRevision: number): void {
  if (startRevision !== revision) throw new Error('AI report history was cleared.');
}

async function readRecent(database: SQLiteDatabase, { connectionId, siteId }: AiReportScope): Promise<StoredAiReport[]> {
  const rows = await database.getAllAsync<unknown>(listRecent, connectionId, siteId, AI_REPORT_HISTORY_LIMIT);
  return rows.flatMap(row => {
    const report = parseStoredAiReport(row);
    return report ? [report] : [];
  });
}

export function getAiReportHistoryRevision(): number {
  return revision;
}

export async function listAiReportHistory(scope: AiReportScope): Promise<StoredAiReport[]> {
  if (!isAiReportScope(scope)) throw new Error('Invalid AI report history scope.');
  const startRevision = revision;
  const { connectionId, siteId } = scope;
  await pendingMutation;
  if (needsClear || startRevision !== revision) return [];
  const reports = await readRecent(await getHistoryDatabase(), { connectionId, siteId });
  return startRevision === revision ? reports : [];
}

export async function saveAiReport(entry: AiReportEntry): Promise<StoredAiReport[]> {
  const report = parseAiReportEntry(entry);
  if (!report) throw new Error('Invalid AI report history entry.');
  const startRevision = revision;
  return queueMutation(async () => {
    verifyRevision(startRevision);
    const database = await getHistoryDatabase();
    const { connectionId, siteId, scopeHash, rangePreset, periodStartMs, periodEndMs, timeZone, snapshotAtMs,
      generatedAt, provider, modelId, promptVersion, text } = report;
    let retained: StoredAiReport[] = [];
    await database.withExclusiveTransactionAsync(async transaction => {
      verifyRevision(startRevision);
      if (needsClear) await transaction.runAsync(clearReports);
      await transaction.runAsync(insertReport, connectionId, siteId, scopeHash, rangePreset, periodStartMs, periodEndMs,
        timeZone, snapshotAtMs, generatedAt, provider, modelId, promptVersion, text);
      await transaction.runAsync(pruneReports, connectionId, siteId, connectionId, siteId, AI_REPORT_HISTORY_LIMIT);
      retained = await readRecent(transaction, { connectionId, siteId });
      verifyRevision(startRevision);
    });
    needsClear = false;
    verifyRevision(startRevision);
    return retained;
  });
}

export async function clearAiReportHistory(): Promise<void> {
  revision += 1;
  await queueMutation(async () => {
    // Keep stale rows hidden if the connection changes but deleting from disk fails.
    needsClear = true;
    const database = await getHistoryDatabase();
    await database.runAsync(clearReports);
    needsClear = false;
  });
}
