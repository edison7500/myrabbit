const { test } = require('node:test');
const assert = require('node:assert/strict');
const createLoader = require('./load-source.cjs');

const legacyKey = 'myrabbit.connection.v1';
const firstConfig = { mode: 'self-host', baseUrl: 'https://analytics.example.test', apiKey: 'first-credential' };
const secondConfig = { ...firstConfig, apiKey: 'second-credential' };

function nativeStorage(legacy) {
  const metadata = new Map();
  const credentials = new Map(legacy ? [[legacyKey, JSON.stringify(legacy)]] : []);
  const faults = {};
  const load = () => createLoader({
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async key => metadata.get(key) ?? null,
      async setItem(key, value) {
        faults.writeMetadata?.(JSON.parse(value));
        metadata.set(key, value);
      },
    } },
    'expo-secure-store': {
      async getItemAsync(key) {
        await faults.readKey?.(key);
        return credentials.get(key) ?? null;
      },
      async setItemAsync(key, value) {
        faults.writeKey?.(key);
        credentials.set(key, value);
      },
      async deleteItemAsync(key) {
        faults.deleteKey?.(key);
        credentials.delete(key);
      },
    },
  })('src/storage/connection.ts');
  return { load, metadata, credentials, faults };
}

test('concurrent native adds are persistent and isolate credentials even at the same server URL', async () => {
  const { load, credentials, metadata } = nativeStorage();
  const storage = load();
  const [first, second] = await Promise.all([storage.saveConnection(firstConfig), storage.saveConnection(secondConfig)]);
  assert.equal(first.connections.length, 1);
  assert.equal(second.connections.length, 2);
  assert.notEqual(first.activeConnectionId, second.activeConnectionId);
  assert.equal(credentials.size, 2);
  assert.equal(JSON.stringify([...metadata]).includes('credential'), false);
  assert.deepEqual(second.connections.map(item => item.baseUrl), [firstConfig.baseUrl, secondConfig.baseUrl]);

  const restarted = load();
  assert.deepEqual(await restarted.loadConnections(), second);
  assert.equal((await restarted.loadConnection()).apiKey, secondConfig.apiKey);
  assert.equal((await restarted.loadConnection(first.activeConnectionId)).apiKey, firstConfig.apiKey);
  const switched = await restarted.activateConnection(first.activeConnectionId);
  assert.deepEqual(switched.connections, second.connections);
  assert.equal((await restarted.loadConnection()).apiKey, firstConfig.apiKey);

  const updated = await restarted.saveConnection({ ...firstConfig, apiKey: 'edited-credential' }, first.activeConnectionId);
  assert.equal(updated.connections.length, 2);
  assert.notEqual(updated.activeConnectionId, first.activeConnectionId);
  assert.equal(await restarted.loadConnection(first.activeConnectionId), null);
  assert.equal((await restarted.loadConnection(second.activeConnectionId)).apiKey, secondConfig.apiKey);
  assert.equal((await restarted.loadConnection()).apiKey, 'edited-credential');
  assert.equal(credentials.size, 2);

  const removed = await restarted.clearConnection(updated.activeConnectionId);
  assert.deepEqual(removed.connections, [second.connections[1]]);
  assert.equal(removed.activeConnectionId, null);
  assert.equal(await restarted.loadConnection(), null);
  assert.equal((await restarted.loadConnection(second.activeConnectionId)).apiKey, secondConfig.apiKey);
  assert.equal(credentials.size, 1);
});

for (const legacyId of [undefined, 'a'.repeat(32)]) {
  test(legacyId ? 'native migration preserves the existing identity' : 'native migration gives a pre-ID connection a durable legacy identity', async () => {
    const { load, credentials } = nativeStorage({ ...firstConfig, connectionId: legacyId });
    const storage = load();
    const imported = await storage.loadConnections();
    const firstId = imported.activeConnectionId;
    if (legacyId) assert.equal(firstId, legacyId);
    else assert.match(firstId, /^legacy-[0-9a-f]{32}$/);
    assert.equal(imported.legacyConnectionId, firstId);
    assert.equal(await storage.loadConnection().then(config => config.apiKey), firstConfig.apiKey);
    const added = await storage.saveConnection(secondConfig);
    assert.equal(added.connections[0].connectionId, firstId);
    assert.equal(credentials.has(legacyKey), true);
    const restarted = load();
    assert.deepEqual(await restarted.loadConnections(), added);
    const removed = await restarted.clearConnection(firstId);
    assert.equal(removed.legacyConnectionId, null);
    assert.equal(removed.activeConnectionId, added.activeConnectionId);
    assert.equal(credentials.has(legacyKey), false);
  });
}

test('failed index migration leaves the legacy credential available for retry', async () => {
  const { load, credentials, metadata, faults } = nativeStorage(firstConfig);
  faults.writeMetadata = () => { throw new Error('storage unavailable'); };
  const storage = load();
  await assert.rejects(storage.saveConnection(secondConfig), /storage unavailable/);
  assert.equal(metadata.size, 0);
  assert.deepEqual([...credentials], [[legacyKey, JSON.stringify(firstConfig)]]);

  delete faults.writeMetadata;
  await storage.saveConnection(secondConfig);
  assert.equal((await storage.loadConnections()).connections.length, 2);
});

test('an add and scoped removal wait for pending legacy migration in order', async () => {
  const id = 'a'.repeat(32);
  const { load, credentials, faults } = nativeStorage({ ...firstConfig, connectionId: id });
  const storage = load();
  const beganRead = Promise.withResolvers();
  const finishRead = Promise.withResolvers();
  faults.readKey = async key => {
    if (key !== legacyKey) return;
    beganRead.resolve();
    await finishRead.promise;
  };

  const migration = storage.loadConnections();
  await beganRead.promise;
  const add = storage.saveConnection(secondConfig);
  const remove = storage.clearConnection(id);
  finishRead.resolve();

  assert.equal((await migration).activeConnectionId, id);
  const added = await add;
  assert.equal(added.connections.length, 2);
  assert.deepEqual((await remove).connections, [added.connections[1]]);
  assert.equal((await storage.loadConnection()).apiKey, secondConfig.apiKey);
  assert.equal(credentials.has(legacyKey), false);
});

test('failed secure write or index commit preserves all existing profiles and allows retry', async () => {
  const { load, credentials, faults } = nativeStorage();
  const storage = load();
  const first = await storage.saveConnection(firstConfig);
  faults.writeKey = () => { throw new Error('secure storage unavailable'); };
  await assert.rejects(storage.saveConnection(secondConfig, first.activeConnectionId), /secure storage unavailable/);
  assert.deepEqual(await storage.loadConnections(), first);
  assert.equal(credentials.size, 1);

  delete faults.writeKey;
  faults.writeMetadata = next => {
    if (next.connections.length === 2) throw new Error('index unavailable');
  };
  await assert.rejects(storage.saveConnection(secondConfig), /index unavailable/);
  assert.deepEqual(await storage.loadConnections(), first);
  assert.equal(credentials.size, 1);

  delete faults.writeMetadata;
  await storage.saveConnection(secondConfig);
  assert.equal((await storage.loadConnections()).connections.length, 2);
});

test('failed removal commit keeps the selected profile and secure key available', async () => {
  const { load, credentials, faults } = nativeStorage();
  const storage = load();
  const saved = await storage.saveConnection(firstConfig);
  faults.writeMetadata = () => { throw new Error('index unavailable'); };
  await assert.rejects(storage.clearConnection(), /index unavailable/);
  assert.deepEqual(await storage.loadConnections(), saved);
  assert.equal((await storage.loadConnection()).apiKey, firstConfig.apiKey);
  assert.equal(credentials.size, 1);
});

test('an interrupted secure removal retries after restart without reimporting the removed legacy connection', async () => {
  const { load, credentials, faults } = nativeStorage(firstConfig);
  const storage = load();
  await storage.loadConnections();
  faults.deleteKey = () => { throw new Error('secure storage unavailable'); };
  const removed = await storage.clearConnection();
  assert.deepEqual(removed, { connections: [], activeConnectionId: null, legacyConnectionId: null });
  assert.equal(credentials.has(legacyKey), true);

  const restarted = load();
  assert.equal(await restarted.loadConnection(), null);
  delete faults.deleteKey;
  assert.deepEqual(await restarted.loadConnections(), removed);
  assert.equal(credentials.has(legacyKey), false);
});

test('browser keeps profiles and credentials in memory for one preview session', async () => {
  const load = () => createLoader()('src/storage/connection.web.ts');
  const storage = load();
  const first = await storage.saveConnection(firstConfig);
  const second = await storage.saveConnection(secondConfig);
  await storage.activateConnection(first.activeConnectionId);
  assert.equal((await storage.loadConnection()).apiKey, firstConfig.apiKey);
  assert.equal(JSON.stringify(second).includes('credential'), false);
  await storage.clearConnection(second.activeConnectionId);
  assert.deepEqual(await storage.loadConnections(), first);
  assert.equal((await load().loadConnections()).connections.length, 0);
});
