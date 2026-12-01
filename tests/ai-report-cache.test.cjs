const assert = require('node:assert/strict');
const test = require('node:test');
const createLoader = require('./load-source.cjs');

const storageKey = 'myrabbit.ai-report-cache.v1';
const report = { text: 'Traffic held steady.', generatedAt: 1_800_000_000_000 };
const legacyRecord = reports => JSON.stringify({ version: 1, reports });

function mockStorage(initial = null, hooks = {}) {
  const values = new Map(initial === null ? [] : [[storageKey, initial]]);
  const operations = [];
  const storage = {
    async getItem(key) {
      operations.push(['read', key]);
      const snapshot = values.get(key) ?? null;
      await hooks.beforeRead?.();
      return snapshot;
    },
    async removeItem(key) {
      operations.push(['remove', key]);
      await hooks.beforeRemove?.();
      values.delete(key);
    },
  };
  return { storage, values, operations };
}

function loadCache(storage, platform = 'ios') {
  const previous = process.env.EXPO_OS;
  process.env.EXPO_OS = platform;
  try {
    return createLoader({ '@react-native-async-storage/async-storage': { __esModule: true, default: storage } })('src/storage/ai-report-cache.ts');
  } finally {
    if (previous === undefined) delete process.env.EXPO_OS;
    else process.env.EXPO_OS = previous;
  }
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('native legacy lookup returns only the report text and timestamp for the exact key', async () => {
  const seed = legacyRecord([{ key: 'digest', ...report, extra: 'private' }]);
  const { storage, values, operations } = mockStorage(seed);
  const cache = loadCache(storage);
  const found = await cache.loadCachedAiReport('digest');
  assert.deepEqual(found, report);
  found.text = 'Mutated by the caller';
  assert.deepEqual(await cache.loadCachedAiReport('digest'), report);
  assert.equal(await cache.loadCachedAiReport('other-digest'), null);
  assert.equal(await cache.loadCachedAiReport(' '), null);
  assert.deepEqual(operations, Array.from({ length: 3 }, () => ['read', storageKey]));
  assert.equal(values.get(storageKey), seed);
});

test('missing or invalid records are misses, and invalid rows do not hide a matching valid report', async () => {
  for (const invalid of [null, 'invalid JSON', 'null', '[]', '{"version":2,"reports":[]}', '{"version":1,"reports":{}}']) {
    const { storage, operations } = mockStorage(invalid);
    assert.equal(await loadCache(storage).loadCachedAiReport('digest'), null);
    assert.deepEqual(operations, [['read', storageKey]]);
  }

  const { storage } = mockStorage(legacyRecord([
    { key: 'bad-date', ...report, generatedAt: 9_000_000_000_000_000 },
    { key: 'bad-negative-date', ...report, generatedAt: -1 },
    { key: 'digest', ...report, text: '  ' },
    { key: 10, ...report },
    { key: 'digest', ...report },
  ]));
  const cache = loadCache(storage);
  assert.equal(await cache.loadCachedAiReport('bad-date'), null);
  assert.equal(await cache.loadCachedAiReport('bad-negative-date'), null);
  assert.deepEqual(await cache.loadCachedAiReport('digest'), report);
});

test('legacy lookup respects the original twenty-entry limit', async () => {
  const entries = Array.from({ length: 21 }, (_, index) => ({ key: `digest-${index}`, ...report }));
  const { storage } = mockStorage(legacyRecord(entries));
  const cache = loadCache(storage);
  assert.deepEqual(await cache.loadCachedAiReport('digest-19'), report);
  assert.equal(await cache.loadCachedAiReport('digest-20'), null);
});

test('legacy clear discards an in-flight read and deletes only the cache entry', async () => {
  const readStarted = deferred();
  const finishRead = deferred();
  const finishRemove = deferred();
  const { storage, values, operations } = mockStorage(legacyRecord([{ key: 'digest', ...report }]), {
    beforeRead() { readStarted.resolve(); return finishRead.promise; },
    beforeRemove() { return finishRemove.promise; },
  });
  values.set('unrelated-preferences', 'keep');
  const cache = loadCache(storage);
  const pending = cache.loadCachedAiReport('digest');
  await readStarted.promise;
  const clear = cache.clearCachedAiReports();
  assert.equal(await cache.loadCachedAiReport('digest'), null);
  finishRead.resolve();
  assert.equal(await pending, null);
  finishRemove.resolve();
  await clear;

  assert.deepEqual(operations, [['read', storageKey], ['remove', storageKey]]);
  assert.equal(values.has(storageKey), false);
  assert.equal(values.get('unrelated-preferences'), 'keep');
  assert.equal(await loadCache(storage).loadCachedAiReport('digest'), null);
});

test('legacy read failures are retryable and a failed clear suppresses lookups while removal can be retried', async () => {
  let failure = 'read';
  const failAt = operation => () => { if (failure === operation) throw new Error('Storage unavailable'); };
  const { storage, values, operations } = mockStorage(legacyRecord([{ key: 'digest', ...report }]), {
    beforeRead: failAt('read'), beforeRemove: failAt('remove'),
  });
  const cache = loadCache(storage);
  await assert.rejects(cache.loadCachedAiReport('digest'), /Storage unavailable/);
  failure = null;
  assert.deepEqual(await cache.loadCachedAiReport('digest'), report);
  failure = 'remove';
  await assert.rejects(cache.clearCachedAiReports(), /Storage unavailable/);
  assert.equal(await cache.loadCachedAiReport('digest'), null);
  assert.equal(values.has(storageKey), true);
  failure = null;
  await cache.clearCachedAiReports();
  assert.equal(await cache.loadCachedAiReport('digest'), null);
  assert.deepEqual(operations, [['read', storageKey], ['read', storageKey], ['remove', storageKey], ['remove', storageKey]]);
  assert.equal(values.has(storageKey), false);
});

test('web never reads or removes legacy report storage', async () => {
  const seed = legacyRecord([{ key: 'digest', ...report }]);
  const { storage, values, operations } = mockStorage(seed);
  const cache = loadCache(storage, 'web');
  assert.equal(await cache.loadCachedAiReport('digest'), null);
  await cache.clearCachedAiReports();
  assert.equal(await cache.loadCachedAiReport('digest'), null);
  assert.deepEqual(operations, []);
  assert.equal(values.get(storageKey), seed);
});
