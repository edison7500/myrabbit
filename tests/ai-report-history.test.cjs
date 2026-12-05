const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');
const createLoader = require('./load-source.cjs');

const scope = { connectionId: 'connection-1', siteId: "site's fixture" };
const alternateSite = { ...scope, siteId: 'site-2' };
const alternateConnection = { ...scope, connectionId: 'connection-2' };
const baseReport = {
  ...scope, scopeHash: 'opaque-digest', rangePreset: 'yesterday',
  periodStartMs: 1_796_018_400_000, periodEndMs: 1_796_104_799_999,
  timeZone: 'Asia/Hong_Kong', snapshotAtMs: 1_796_115_600_000, generatedAt: 1_796_115_610_000,
  provider: 'openrouter', modelId: 'fixture/text-model', promptVersion: 1,
  text: "Yesterday's traffic held steady.",
};

function makeReport(text, offsets = {}) {
  return { ...baseReport, text, ...offsets };
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function sqliteFixture(t, hooks = {}) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const calls = { opens: 0, closes: 0, commits: 0, rollbacks: 0 };
  const statements = {
    async execAsync(query) {
      await hooks.beforeSchema?.(query);
      sqlite.exec(query);
    },
    async runAsync(query, ...values) {
      await hooks.beforeRun?.(query);
      const result = sqlite.prepare(query).run(...values);
      await hooks.afterRun?.(query);
      return result;
    },
    async getAllAsync(query, ...values) {
      return sqlite.prepare(query).all(...values);
    },
    async getFirstAsync(query, ...values) {
      return sqlite.prepare(query).get(...values) ?? null;
    },
  };
  const database = {
    ...statements,
    async closeAsync() { calls.closes++; },
    async withExclusiveTransactionAsync(action) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        await action(statements);
        sqlite.exec('COMMIT');
        calls.commits++;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        calls.rollbacks++;
        throw error;
      }
    },
  };
  const load = () => createLoader({
    'expo-sqlite': { async openDatabaseAsync(name) {
      assert.equal(name, 'myrabbit.ai-report-history.v1.db');
      calls.opens++;
      return database;
    } },
  })('src/storage/ai-report-history.ts');
  return { api: load(), sqlite, calls, load };
}

test('SQLite binds report data, appends separate entries and keeps the newest three per connection and site', async t => {
  const { api, calls, load, sqlite } = sqliteFixture(t);
  assert.deepEqual(await api.listAiReportHistory(scope), []);
  const baseline = (await api.saveAiReport({ ...baseReport, apiKey: 'must-not-be-persisted', rawMetrics: { users: 123 } }))[0];
  assert.deepEqual(baseline, { ...baseReport, id: 1 });
  await api.saveAiReport(makeReport('Other site', alternateSite));
  await api.saveAiReport(makeReport('Other connection', alternateConnection));
  await api.saveAiReport(makeReport('Newer first', { generatedAt: baseReport.generatedAt + 1 }));
  await api.saveAiReport(makeReport('Newer same timestamp', { generatedAt: baseReport.generatedAt + 1 }));
  await api.saveAiReport(makeReport('Newest', { generatedAt: baseReport.generatedAt + 2 }));
  const kept = await api.saveAiReport(makeReport('Older arrival', { generatedAt: baseReport.generatedAt - 1 }));

  assert.deepEqual(kept.map(({ text }) => text), ['Newest', 'Newer same timestamp', 'Newer first']);
  assert.deepEqual(await load().listAiReportHistory(scope), kept);
  assert.equal((await api.listAiReportHistory(alternateSite))[0].text, 'Other site');
  assert.equal((await api.listAiReportHistory(alternateConnection))[0].text, 'Other connection');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM ai_report_history').get().count, 5);
  assert.equal(calls.commits, 8);
});

test('SQLite migrates existing history for custom reports and preserves IDs after failed migration and retry', async t => {
  let failMigration = true;
  const { api, load, sqlite, calls } = sqliteFixture(t, {
    beforeSchema(query) {
      if (failMigration && query.includes('CREATE INDEX')) throw new Error('Migration failed');
    },
  });
  sqlite.exec(`
    CREATE TABLE ai_report_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, connection_id TEXT NOT NULL, site_id TEXT NOT NULL,
      scope_hash TEXT NOT NULL, range_preset TEXT NOT NULL, period_start_ms INTEGER, period_end_ms INTEGER,
      time_zone TEXT NOT NULL, snapshot_at_ms INTEGER NOT NULL, generated_at_ms INTEGER NOT NULL,
      provider TEXT NOT NULL CHECK (provider IN ('ollama', 'openrouter')), model_id TEXT NOT NULL,
      prompt_version INTEGER NOT NULL, text TEXT NOT NULL
    );
    CREATE INDEX ai_report_history_scope_recency
      ON ai_report_history (connection_id, site_id, generated_at_ms DESC, id DESC);
  `);
  const insertLegacy = sqlite.prepare('INSERT INTO ai_report_history VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const { connectionId, siteId, scopeHash, rangePreset, periodStartMs, periodEndMs, timeZone, snapshotAtMs,
    generatedAt, provider, modelId, promptVersion, text } = baseReport;
  insertLegacy.run(1, connectionId, siteId, scopeHash, rangePreset, periodStartMs, periodEndMs, timeZone, snapshotAtMs,
    generatedAt, provider, modelId, promptVersion, text);
  insertLegacy.run(8, connectionId, siteId, scopeHash, rangePreset, periodStartMs, periodEndMs, timeZone, snapshotAtMs,
    generatedAt, 'ollama', 'local-model', promptVersion, text);
  sqlite.exec('DELETE FROM ai_report_history WHERE id = 8');

  await assert.rejects(api.listAiReportHistory(scope), /Migration failed/);
  assert.equal(calls.rollbacks, 1);
  assert.equal(sqlite.prepare('PRAGMA user_version').get().user_version, 0);
  assert.equal(sqlite.prepare('SELECT provider FROM ai_report_history WHERE id = 1').get().provider, 'openrouter');
  failMigration = false;
  assert.deepEqual(await api.listAiReportHistory(scope), [{ ...baseReport, id: 1 }]);
  const customReport = makeReport('A report from the custom provider', { provider: 'custom', modelId: 'custom-model' });
  const saved = await api.saveAiReport(customReport);
  assert.deepEqual(saved, [{ ...customReport, id: 9 }, { ...baseReport, id: 1 }]);
  assert.deepEqual(await load().listAiReportHistory(scope), saved);
});

test('native failed initialization is retryable and failed pruning rolls back the insert', async t => {
  let schemaFailed = false;
  let failPrune = false;
  const { api, calls } = sqliteFixture(t, {
    beforeSchema() {
      if (!schemaFailed) { schemaFailed = true; throw new Error('Database temporarily unavailable'); }
    },
    beforeRun(query) { if (failPrune && query.includes('id NOT IN')) throw new Error('Prune failed'); },
  });
  await assert.rejects(api.listAiReportHistory(scope), /Database temporarily unavailable/);
  const baseline = await api.saveAiReport(baseReport);
  assert.equal(calls.opens, 2);
  assert.equal(calls.closes, 1);
  failPrune = true;
  await assert.rejects(api.saveAiReport(makeReport('Never committed')), /Prune failed/);
  assert.equal(calls.rollbacks, 1);
  assert.deepEqual(await api.listAiReportHistory(scope), baseline);
  failPrune = false;
  assert.equal((await api.saveAiReport(makeReport('Retry succeeded')))[0].text, 'Retry succeeded');
});

test('clear invalidates both running and queued native writes and preserves later writes', async t => {
  const inserted = deferred();
  const resume = deferred();
  let pause = true;
  const { api, calls } = sqliteFixture(t, {
    async afterRun(query) {
      if (pause && query.includes('INSERT INTO')) {
        pause = false;
        inserted.resolve();
        await resume.promise;
      }
    },
  });
  const writing = assert.rejects(api.saveAiReport(baseReport), /history was cleared/);
  const queued = assert.rejects(api.saveAiReport(makeReport('Queued')), /history was cleared/);
  await inserted.promise;
  const staleRead = api.listAiReportHistory(scope);
  const clearing = api.clearAiReportHistory();
  try {
    assert.equal(api.getAiReportHistoryRevision(), 1);
  } finally {
    resume.resolve();
  }
  const afterClear = api.saveAiReport(makeReport('After clear'));
  await Promise.all([writing, queued, clearing]);
  assert.deepEqual(await staleRead, []);
  assert.equal(calls.rollbacks, 1);
  assert.deepEqual((await afterClear).map(({ text }) => text), ['After clear']);
});

test('failed native clear hides obsolete reports and the next committed save purges them', async t => {
  let failClear = false;
  const { api, sqlite } = sqliteFixture(t, {
    beforeRun(query) { if (failClear && query === 'DELETE FROM ai_report_history') throw new Error('Clear failed'); },
  });
  await api.saveAiReport(baseReport);
  failClear = true;
  await assert.rejects(api.clearAiReportHistory(), /Clear failed/);
  assert.equal(api.getAiReportHistoryRevision(), 1);
  assert.deepEqual(await api.listAiReportHistory(scope), []);
  failClear = false;
  await api.saveAiReport(makeReport('New scope', alternateSite));
  assert.deepEqual(await api.listAiReportHistory(scope), []);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM ai_report_history').get().count, 1);
});

test('storage validates input and skips corrupt native rows without exposing metadata outside the contract', async t => {
  const { api, sqlite } = sqliteFixture(t);
  for (const changes of [{ provider: 'unknown' }, { text: '' }, { generatedAt: Infinity }, { promptVersion: 0 },
    { siteId: '' }, { rangePreset: 'unknown' }, { timeZone: 'Unknown/Example' }, { periodStartMs: 2, periodEndMs: 1 }]) {
    await assert.rejects(api.saveAiReport({ ...baseReport, ...changes }), /Invalid AI report history entry/);
  }
  await assert.rejects(api.listAiReportHistory({ ...scope, siteId: ' ' }), /Invalid AI report history scope/);
  const [entry] = await api.saveAiReport({ ...baseReport, rangePreset: 'all-time', periodStartMs: null, periodEndMs: null });
  assert.equal(entry.periodStartMs, null);
  assert.equal(entry.periodEndMs, null);
  sqlite.prepare('UPDATE ai_report_history SET time_zone = ? WHERE id = ?').run('Unknown/Example', entry.id);
  assert.deepEqual(await api.listAiReportHistory(scope), []);
});

test('web matches scoped recency, retains only in memory and invalidates queued reports on clear', async () => {
  const load = () => createLoader()('src/storage/ai-report-history.web.ts');
  const api = load();
  for (const text of ['One', 'Two', 'Three', 'Four']) await api.saveAiReport(makeReport(text));
  await api.saveAiReport(makeReport('Other site', alternateSite));
  const recent = await api.listAiReportHistory(scope);
  assert.deepEqual(recent.map(({ text }) => text), ['Four', 'Three', 'Two']);
  recent[0].text = 'Changed by caller';
  assert.equal((await api.listAiReportHistory(scope))[0].text, 'Four');
  assert.equal((await api.listAiReportHistory(alternateSite))[0].text, 'Other site');
  assert.deepEqual(await load().listAiReportHistory(scope), []);

  const queued = assert.rejects(api.saveAiReport(makeReport('Queued')), /history was cleared/);
  const clear = api.clearAiReportHistory();
  assert.equal(api.getAiReportHistoryRevision(), 1);
  await Promise.all([queued, clear]);
  assert.deepEqual(await api.listAiReportHistory(scope), []);
  assert.deepEqual(await api.listAiReportHistory(alternateSite), []);
});
