import {
  AI_REPORT_HISTORY_LIMIT,
  isAiReportScope,
  parseAiReportEntry,
  type AiReportEntry,
  type AiReportScope,
  type StoredAiReport,
} from './ai-report-history-types';

export type { AiReportEntry, AiReportScope, StoredAiReport } from './ai-report-history-types';

const reportsByScope = new Map<string, StoredAiReport[]>();
let nextId = 1;
let revision = 0;
let pendingMutation = Promise.resolve();

function scopeKey({ connectionId, siteId }: AiReportScope): string {
  return JSON.stringify([connectionId, siteId]);
}

function queueMutation<T>(action: () => T): Promise<T> {
  const mutation = pendingMutation.then(action);
  pendingMutation = mutation.then(() => {}, () => {});
  return mutation;
}

export function getAiReportHistoryRevision(): number {
  return revision;
}

export async function listAiReportHistory(scope: AiReportScope): Promise<StoredAiReport[]> {
  if (!isAiReportScope(scope)) throw new Error('Invalid AI report history scope.');
  const startRevision = revision;
  const key = scopeKey(scope);
  await pendingMutation;
  if (startRevision !== revision) return [];
  return reportsByScope.get(key)?.map(report => ({ ...report })) ?? [];
}

export async function saveAiReport(entry: AiReportEntry): Promise<StoredAiReport[]> {
  const report = parseAiReportEntry(entry);
  if (!report) throw new Error('Invalid AI report history entry.');
  const startRevision = revision;
  return queueMutation(() => {
    if (startRevision !== revision) throw new Error('AI report history was cleared.');
    const key = scopeKey(report);
    const recent = [{ ...report, id: nextId++ }, ...(reportsByScope.get(key) ?? [])];
    recent.sort((left, right) => right.generatedAt - left.generatedAt || right.id - left.id);
    const retained = recent.slice(0, AI_REPORT_HISTORY_LIMIT);
    reportsByScope.set(key, retained);
    return retained.map(report => ({ ...report }));
  });
}

export async function clearAiReportHistory(): Promise<void> {
  revision += 1;
  await queueMutation(() => { reportsByScope.clear(); });
}
