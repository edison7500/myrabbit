const assert = require('node:assert/strict');
const test = require('node:test');
const createLoader = require('./load-source.cjs');

const storageKey = 'myrabbit.ollama.v1';
const ollama = { provider: 'ollama', baseUrl: 'https://ollama.example.test', model: 'local-model', apiKey: 'ollama-fixture-key' };
const openrouter = { provider: 'openrouter', model: 'provider/remote-model', apiKey: 'openrouter-fixture-key' };
const custom = { provider: 'custom', baseUrl: 'https://api.example.test/v1', model: 'custom-fixture-model', apiKey: 'custom-fixture-key' };

function nativeStorage(initial = null, hooks = {}) {
  let stored = initial;
  const calls = [];
  const load = createLoader({ 'expo-secure-store': {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 7,
    async getItemAsync(key) {
      assert.equal(key, storageKey);
      return stored;
    },
    async setItemAsync(key, value, options) {
      assert.equal(key, storageKey);
      assert.deepEqual(options, { keychainAccessible: 7 });
      const record = JSON.parse(value);
      calls.push(['save', record.activeProvider]);
      await hooks.beforeSave?.(record);
      stored = value;
    },
    async deleteItemAsync(key) {
      assert.equal(key, storageKey);
      calls.push(['delete']);
      await hooks.beforeDelete?.();
      stored = null;
    },
  } });
  return {
    api: load('src/storage/ai-report.ts'),
    changes: load('src/storage/ai-report-config-changes.ts'),
    calls,
    stored: () => stored,
  };
}

test('OpenRouter configuration expects the raw API key and trims the key and model', () => {
  const { normalizeOpenRouterConfig, normalizeOpenRouterKey } = createLoader()('src/storage/ai-report-config.ts');
  assert.deepEqual(normalizeOpenRouterConfig({ model: ' provider/remote-model ', apiKey: ' fixture-key\n' }), {
    model: 'provider/remote-model', apiKey: 'fixture-key',
  });
  assert.throws(() => normalizeOpenRouterKey(' '), /Enter an OpenRouter API key/);
  for (const invalid of ['Bearer fixture-key', 'fixture\nkey', 'fixture🔑']) {
    assert.throws(() => normalizeOpenRouterKey(invalid), /Paste only the OpenRouter API key/);
  }
  assert.throws(() => normalizeOpenRouterConfig({ model: ' ', apiKey: 'fixture-key' }), /Select an OpenRouter model/);
});

test('native storage reads old Ollama settings without mutation then preserves them when switching providers', async () => {
  const { provider, ...legacy } = ollama;
  const initial = JSON.stringify(legacy);
  const { api, changes, calls, stored } = nativeStorage(initial);
  const notifications = [];
  const unsubscribe = changes.subscribeAiReportConfig(() => notifications.push(changes.getAiReportConfigRevision()));

  assert.deepEqual(await api.loadAiReportProviderStatus(), { activeProvider: provider });
  assert.deepEqual(await api.loadAiReportConfig(), ollama);
  assert.equal(await api.loadAiReportConfig('openrouter'), null);
  assert.equal(stored(), initial);
  assert.deepEqual(calls, []);
  assert.deepEqual(notifications, []);

  await api.saveAiReportConfig(openrouter);
  assert.deepEqual(await api.loadAiReportConfig(), openrouter);
  assert.deepEqual(await api.loadAiReportConfig('ollama'), ollama);
  assert.deepEqual(JSON.parse(stored()), {
    version: 3, activeProvider: 'openrouter', ollama: legacy,
    openrouter: { model: openrouter.model, apiKey: openrouter.apiKey }, custom: null,
  });
  await api.activateAiReportProvider('ollama');
  assert.deepEqual(await api.loadAiReportConfig(), ollama);
  await api.activateAiReportProvider('ollama');
  assert.deepEqual(calls, [['save', 'openrouter'], ['save', 'ollama']]);

  await api.clearAiReportConfig('ollama');
  assert.deepEqual(await api.loadAiReportProviderStatus(), { activeProvider: null });
  assert.equal(await api.loadAiReportConfig(), null);
  assert.deepEqual(await api.loadAiReportConfig('openrouter'), openrouter);
  assert.deepEqual(notifications, [1, 2, 3]);
  unsubscribe();
  await api.clearAiReportConfig('openrouter');
  assert.equal(stored(), null);
  assert.deepEqual(calls.at(-1), ['delete']);
  assert.deepEqual(notifications, [1, 2, 3]);
});

test('native storage upgrades version 2 settings when saving a custom provider and preserves all credentials', async () => {
  const { provider: ollamaProvider, ...ollamaConfig } = ollama;
  const { provider: openRouterProvider, ...openRouterConfig } = openrouter;
  const { provider: customProvider, ...customConfig } = custom;
  const initial = JSON.stringify({ version: 2, activeProvider: openRouterProvider, ollama: ollamaConfig, openrouter: openRouterConfig });
  const { api, calls, stored } = nativeStorage(initial);
  assert.deepEqual(await api.loadAiReportConfig(), openrouter);
  assert.equal(await api.loadAiReportConfig(customProvider), null);
  assert.equal(stored(), initial);
  assert.deepEqual(calls, []);

  await api.saveAiReportConfig({ ...custom, model: ` ${custom.model} `, apiKey: ` ${custom.apiKey} ` });
  assert.deepEqual(await api.loadAiReportConfig(), custom);
  assert.deepEqual(JSON.parse(stored()), {
    version: 3, activeProvider: customProvider, ollama: ollamaConfig, openrouter: openRouterConfig, custom: customConfig,
  });
  await api.activateAiReportProvider(ollamaProvider);
  assert.deepEqual(await api.loadAiReportConfig(), ollama);
  await api.activateAiReportProvider(customProvider);
  await api.clearAiReportConfig(ollamaProvider);
  await api.clearAiReportConfig(openRouterProvider);
  assert.deepEqual(await api.loadAiReportConfig(), custom);
  assert.equal(JSON.parse(stored()).custom.apiKey, custom.apiKey);
  await api.clearAiReportConfig(customProvider);
  assert.deepEqual(await api.loadAiReportProviderStatus(), { activeProvider: null });
  assert.equal(stored(), null);
  assert.deepEqual(calls.at(-1), ['delete']);
});

test('native storage keeps generation options independently for each provider', async () => {
  const { api, stored } = nativeStorage();
  const ollamaOptions = { ...ollama, outputTokenLimit: 512 };
  const openRouterOptions = { ...openrouter, thinking: true, outputTokenLimit: 2048 };
  const customOptions = { ...custom, thinking: true, outputTokenLimit: 4096 };
  await api.saveAiReportConfig(ollamaOptions);
  await api.saveAiReportConfig(openRouterOptions);
  await api.saveAiReportConfig(customOptions);

  const restored = nativeStorage(stored()).api;
  assert.deepEqual(await restored.loadAiReportConfig(), customOptions);
  assert.deepEqual(await restored.loadAiReportConfig('ollama'), ollamaOptions);
  assert.deepEqual(await restored.loadAiReportConfig('openrouter'), openRouterOptions);

  await restored.saveAiReportConfig({ ...custom, thinking: false, outputTokenLimit: 1024 });
  assert.deepEqual(await restored.loadAiReportConfig(), custom);
  assert.deepEqual(await restored.loadAiReportConfig('openrouter'), openRouterOptions);
});

test('invalid stored output limits fall back to the default without losing provider settings', async () => {
  const { provider, ...customConfig } = custom;
  const { getAiReportOutputTokenLimit } = createLoader()('src/storage/ai-report-options.ts');
  for (const outputTokenLimit of [null, '2048', 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    const initial = JSON.stringify({
      version: 3, activeProvider: provider, ollama: null, openrouter: null,
      custom: { ...customConfig, outputTokenLimit },
    });
    const { api, calls, stored } = nativeStorage(initial);
    const restored = await api.loadAiReportConfig();
    assert.deepEqual(restored, custom);
    assert.equal(getAiReportOutputTokenLimit(restored.outputTokenLimit), 1024);
    assert.equal(stored(), initial);
    assert.deepEqual(calls, []);
  }
});

test('overlapping native saves and activation serialize without losing provider credentials', async () => {
  let releaseWrite;
  let onWriteStarted;
  const pausedWrite = new Promise(resolve => { releaseWrite = resolve; });
  const writeStarted = new Promise(resolve => { onWriteStarted = resolve; });
  const { api, calls } = nativeStorage(null, {
    async beforeSave(record) {
      if (record.ollama && !record.openrouter) {
        onWriteStarted();
        await pausedWrite;
      }
    },
  });
  const first = api.saveAiReportConfig(ollama);
  const second = api.saveAiReportConfig(openrouter);
  const third = api.saveAiReportConfig(custom);
  const activate = api.activateAiReportProvider('ollama');
  const activeConfig = api.loadAiReportConfig();
  try {
    await writeStarted;
    assert.deepEqual(calls, [['save', 'ollama']]);
  } finally {
    releaseWrite();
  }
  await Promise.all([first, second, third, activate]);
  assert.deepEqual(await activeConfig, ollama);
  assert.deepEqual(await api.loadAiReportConfig('openrouter'), openrouter);
  assert.deepEqual(await api.loadAiReportConfig('custom'), custom);
  assert.deepEqual(calls, [['save', 'ollama'], ['save', 'openrouter'], ['save', 'custom'], ['save', 'ollama']]);
});

test('failed native writes and removals preserve saved credentials and do not publish a revision', async () => {
  let writeError = false;
  let deleteError = false;
  const { api, changes, stored } = nativeStorage(null, {
    beforeSave() { if (writeError) throw new Error('Unable to write'); },
    beforeDelete() { if (deleteError) throw new Error('Unable to remove'); },
  });
  await api.saveAiReportConfig(ollama);
  const original = stored();
  writeError = true;
  await assert.rejects(api.saveAiReportConfig(openrouter), /Unable to write/);
  assert.equal(stored(), original);
  assert.equal(changes.getAiReportConfigRevision(), 1);
  deleteError = true;
  await assert.rejects(api.clearAiReportConfig('ollama'), /Unable to remove/);
  assert.deepEqual(await api.loadAiReportConfig(), ollama);
  assert.equal(stored(), original);
  assert.equal(changes.getAiReportConfigRevision(), 1);

  writeError = false;
  await api.saveAiReportConfig(openrouter);
  await api.clearAiReportConfig('ollama');
  assert.deepEqual(await api.loadAiReportConfig(), openrouter);
  assert.equal(await api.loadAiReportConfig('ollama'), null);
  assert.equal(changes.getAiReportConfigRevision(), 3);
});

test('invalid or future-version native records do not expose secrets or overwrite existing bytes', async () => {
  for (const record of ['corrupt payload with a key', '{"version":99,"apiKey":"private"}',
    '{"version":2,"activeProvider":"openrouter","ollama":null,"openrouter":null}',
    '{"version":3,"activeProvider":"custom","ollama":null,"openrouter":null,"custom":{"baseUrl":"https://valid.example.test","apiKey":"private"}}']) {
    const { api, changes, calls, stored } = nativeStorage(record);
    const expected = { message: 'The saved AI report settings are invalid.' };
    await assert.rejects(api.loadAiReportConfig(), expected);
    await assert.rejects(api.loadAiReportProviderStatus(), expected);
    await assert.rejects(api.saveAiReportConfig(openrouter), expected);
    assert.equal(stored(), record);
    assert.deepEqual(calls, []);
    assert.equal(changes.getAiReportConfigRevision(), 0);
  }
});

test('web uses independent memory-only provider configs and a fresh module starts empty', async () => {
  const load = createLoader();
  const api = load('src/storage/ai-report.web.ts');
  const { getAiReportConfigRevision } = load('src/storage/ai-report-config-changes.ts');
  await assert.rejects(api.activateAiReportProvider('openrouter'), /Save settings/);
  await api.clearAiReportConfig('openrouter');
  assert.equal(getAiReportConfigRevision(), 0);
  await api.saveAiReportConfig(ollama);
  await api.saveAiReportConfig(openrouter);
  const customOptions = { ...custom, thinking: true, outputTokenLimit: 4096 };
  await api.saveAiReportConfig(customOptions);
  assert.deepEqual(await api.loadAiReportConfig(), customOptions);

  const copy = await api.loadAiReportConfig('ollama');
  copy.apiKey = 'changed-after-load';
  assert.deepEqual(await api.loadAiReportConfig('ollama'), ollama);
  await api.activateAiReportProvider('ollama');
  await api.clearAiReportConfig('ollama');
  assert.deepEqual(await api.loadAiReportProviderStatus(), { activeProvider: null });
  assert.deepEqual(await api.loadAiReportConfig('openrouter'), openrouter);
  assert.deepEqual(await api.loadAiReportConfig('custom'), customOptions);
  assert.equal(getAiReportConfigRevision(), 5);

  const freshApi = createLoader()('src/storage/ai-report.web.ts');
  assert.deepEqual(await freshApi.loadAiReportProviderStatus(), { activeProvider: null });
  assert.equal(await freshApi.loadAiReportConfig('openrouter'), null);
  assert.equal(await freshApi.loadAiReportConfig('custom'), null);
});
