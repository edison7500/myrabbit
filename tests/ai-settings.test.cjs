const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

const { lightColors } = createLoader()('src/constants/theme.ts');
const { OllamaError } = createLoader({ 'expo/fetch': {} })('src/api/ollama/client.ts');
const { OpenRouterError } = createLoader({ 'expo/fetch': {} })('src/api/openrouter/client.ts');
const { emptyAiReportRecord, getSavedAiReportConfig, withSavedAiReportConfig, withActiveAiReportProvider, withoutAiReportConfig } =
  createLoader()('src/storage/ai-report-config.ts');
const savedConfig = { provider: 'ollama', baseUrl: 'https://ollama.example.test', apiKey: 'old-token', model: 'old-model' };
const savedOpenRouter = { provider: 'openrouter', apiKey: 'router-token', model: 'openrouter/free' };

async function settings(t, { initial = null, other = null, read, readStatus, list, listOpenRouter, testCustom, save } = {}) {
  const requests = [], openRouterRequests = [], customRequests = [];
  const removalPrompts = [];
  let stored = [other, initial].filter(Boolean).reduce(withSavedAiReportConfig, emptyAiReportRecord);
  let page = initial?.provider ?? 'ollama';
  let focused = true;
  const Picker = Object.assign(({ children, ...props }) => React.createElement('Picker', props, children), { Item: 'PickerItem' });
  const load = createLoader({
    '@expo/ui': { Host: 'Host', Picker, Switch: 'Switch' },
    'expo-router': { useFocusEffect: effect => React.useEffect(() => focused ? effect() : undefined, [effect, focused]) },
    'lucide-react-native': { Cloud: 'Cloud', Plug: 'Plug', Server: 'Server', Sparkles: 'Sparkles' },
    'react-native': {
      View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', ActivityIndicator: 'Progress', StyleSheet: { create: value => value },
      Alert: { alert: (...args) => { removalPrompts.push(args); } },
    },
    '@/components/analytics-ui': { Surface: 'Surface' },
    '@/components/screen': { Screen: 'Screen' },
    '@/components/settings-table': { SettingsTable: 'SettingsTable' },
    '@/stores/theme': { useTheme: () => ({ colors: lightColors, scheme: 'light' }) },
    '@/api/custom/client': {
      CustomAIError: class extends Error {},
      async testCustomConnection(config, signal) {
        customRequests.push({ config, signal });
        await testCustom?.(config, signal);
      },
    },
    '@/api/ollama/client': {
      OllamaError,
      async listOllamaModels(connection, signal) {
        requests.push({ connection, signal });
        return list ? list(connection, signal) : ['first-model', 'second-model'];
      },
    },
    '@/api/openrouter/client': {
      OpenRouterError,
      async listOpenRouterModels(apiKey, signal) {
        openRouterRequests.push({ apiKey, signal });
        return listOpenRouter ? listOpenRouter(apiKey, signal) : ['openrouter/free', 'test/free-demo:free'];
      },
    },
    '@/storage/ai-report': {
      loadAiReportConfig: read ?? (async provider => getSavedAiReportConfig(stored, provider)),
      loadAiReportProviderStatus: readStatus ?? (async () => ({ activeProvider: stored.activeProvider })),
      async saveAiReportConfig(config) { await save?.(config); updateStorage(withSavedAiReportConfig(stored, config)); },
      async clearAiReportConfig(provider) { updateStorage(withoutAiReportConfig(stored, provider)); },
      async activateAiReportProvider(provider) { updateStorage(withActiveAiReportProvider(stored, provider)); },
    },
  });
  const { notifyAiReportConfigChanged } = load('src/storage/ai-report-config-changes.ts');
  function updateStorage(next) {
    stored = next;
    notifyAiReportConfigChanged();
  }
  const { AiSettings, AiProvidersScreen, AiProviderSettingsScreen } = load('src/features/settings/ai-settings.tsx');
  const { default: CustomSettingsRoute } = load('src/app/(tabs)/settings/ai-provider/custom.tsx');
  function screen(location) {
    if (location === 'settings') return React.createElement(AiSettings);
    if (location === 'providers') return React.createElement(AiProvidersScreen);
    if (location === 'custom') return React.createElement(CustomSettingsRoute);
    return React.createElement(AiProviderSettingsScreen, { provider: location });
  }
  async function mount(location) {
    let root;
    await act(async () => { root = create(screen(location)); });
    t.after(async () => { await act(async () => root.unmount()); });
    return root;
  }
  const tree = await mount(page);
  const button = label => tree.root.findAllByType('Pressable').find(node => [node.findByType('Text').props.children].flat().join('') === label);
  const input = label => tree.root.findAllByType('TextInput').find(node => node.props.accessibilityLabel === label);
  const picker = (id = 'ollama-model-picker') => tree.root.findAllByType('Picker').find(node => node.props.testID === id);
  const thinkingSwitch = () => tree.root.findByType('Switch');
  return {
    button, input, requests, openRouterRequests, customRequests, picker, removalPrompts, thinkingSwitch,
    stored: (provider = 'ollama') => getSavedAiReportConfig(stored, provider),
    active: () => stored.activeProvider,
    text: () => tree.root.findAllByType('Text').map(node => [node.props.children].flat().join('')).join('\n'),
    alert: () => tree.root.findAllByType('Text').find(node => node.props.accessibilityRole === 'alert')?.props.children,
    async edit(label, value) { await act(async () => input(label).props.onChangeText(value)); },
    async changeThinking(value) { await act(async () => thinkingSwitch().props.onValueChange(value)); },
    async press(label) { await act(async () => { void button(label).props.onPress(); }); },
    async respondToRemoval(action) {
      const [, , buttons, options] = removalPrompts.at(-1);
      const respond = action === 'dismiss' ? options.onDismiss : buttons.find(item => item.style === action).onPress;
      await act(async () => respond());
    },
    async navigate(location) { await act(async () => { page = location; tree.update(screen(page)); }); },
    async mountTable(location) {
      const root = await mount(location);
      return {
        rows: () => root.root.findByType('SettingsTable').props.rows,
        screen: () => root.root.findByType('Screen').props,
      };
    },
    async blur() {
      await act(async () => { focused = false; tree.update(screen(page)); });
    },
  };
}

test('Ollama settings test explicitly, save a selected installed model and remove locally', async t => {
  const view = await settings(t);
  const url = 'Ollama server URL';
  const key = 'Ollama Bearer token';
  assert.equal(view.requests.length, 0);
  assert.equal(view.input(key).props.secureTextEntry, true);
  await view.edit(url, 'https://local.example.test/');
  await view.edit(key, '  sample-token  ');
  assert.equal(view.requests.length, 0);
  await view.press('Test Connection');
  assert.deepEqual(view.requests[0].connection, { baseUrl: 'https://local.example.test', apiKey: 'sample-token' });
  assert.match(view.text(), /Bearer token \(optional\)/);
  assert.match(view.text(), /Connected to your Ollama server/);
  assert.equal(view.button('Save Ollama Settings').props.disabled, true);
  await view.press('Save Ollama Settings');
  assert.equal(view.stored(), null);
  await act(async () => view.picker().props.onValueChange('uninstalled'));
  assert.equal(view.button('Save Ollama Settings').props.disabled, true);
  await act(async () => view.picker().props.onValueChange('second-model'));
  await view.press('Save Ollama Settings');
  assert.deepEqual(view.stored(), { provider: 'ollama', baseUrl: 'https://local.example.test', apiKey: 'sample-token', model: 'second-model' });
  assert.match(view.text(), /Saved model: second-model/);
  await view.press('Remove Ollama Settings');
  assert.equal(view.removalPrompts[0][0], 'Remove Ollama settings?');
  assert.equal(view.stored()?.model, 'second-model');
  await view.press('Remove Ollama Settings');
  assert.equal(view.removalPrompts.length, 1);
  await view.respondToRemoval('cancel');
  assert.equal(view.stored()?.model, 'second-model');
  assert.match(view.text(), /Ollama settings saved/);
  assert.equal(view.picker().props.selectedValue, 'second-model');
  await view.press('Remove Ollama Settings');
  await view.respondToRemoval('destructive');
  assert.equal(view.stored(), null);
  assert.equal(view.input(url).props.value, '');
  assert.equal(view.input(key).props.value, '');
  assert.equal(view.requests.length, 1);
});

test('edits and tab blur cancel verification without reusing a Bearer token or a late response', async t => {
  const pending = [];
  const view = await settings(t, { initial: savedConfig, list: () => new Promise(resolve => pending.push(resolve)) });
  await view.press('Test Connection');
  assert.equal(view.requests[0].connection.apiKey, 'old-token');
  await view.edit('Ollama server URL', 'https://new.example.test');
  assert.equal(view.requests[0].signal.aborted, true);
  assert.equal(view.input('Ollama Bearer token').props.value, '');
  await view.press('Test Connection');
  assert.deepEqual(view.requests[1].connection, { baseUrl: 'https://new.example.test', apiKey: '' });
  await act(async () => pending[0](['stale-model']));
  assert.equal(view.picker(), undefined);
  assert.ok(view.button('Cancel Test'));
  await view.blur();
  assert.equal(view.requests[1].signal.aborted, true);
  await act(async () => pending[1](['late-model']));
  assert.equal(view.picker(), undefined);
  assert.equal(view.button('Save Ollama Settings').props.disabled, true);
  assert.deepEqual(view.stored(), savedConfig);
});

test('denied and empty model lists recover, and a failed save keeps the previous settings', async t => {
  let listCalls = 0;
  let saveCalls = 0;
  const view = await settings(t, { initial: savedConfig, async list() {
    listCalls += 1;
    if (listCalls === 1) throw new OllamaError('forbidden');
    return listCalls === 2 ? [] : ['replacement-model'];
  }, async save() {
    if (++saveCalls === 1) throw new Error('storage unexpectedly unavailable');
  } });
  assert.equal(view.requests.length, 0);
  await view.press('Test Connection');
  assert.match(view.text(), /server denied access/i);
  assert.equal(view.button('Save Ollama Settings').props.disabled, true);
  await view.press('Test Connection');
  assert.match(view.text(), /no installed models/i);
  assert.equal(view.button('Save Ollama Settings').props.disabled, true);
  await view.press('Test Connection');
  assert.equal(view.picker().props.selectedValue, 'replacement-model');
  await view.press('Save Ollama Settings');
  assert.match(view.text(), /Could not save the Ollama settings/);
  assert.match(view.text(), /Saved model: old-model/);
  assert.deepEqual(view.stored(), savedConfig);
  await view.press('Save Ollama Settings');
  assert.deepEqual(view.stored(), { ...savedConfig, model: 'replacement-model' });
  assert.equal(view.requests.length, 3);
});

test('a supplied token requires HTTPS before model discovery', async t => {
  const view = await settings(t);
  await view.edit('Ollama server URL', 'http://ollama.example.test:11434');
  await view.edit('Ollama Bearer token', 'sample-token');
  await view.press('Test Connection');
  assert.match(view.text(), /Use HTTPS/);
  assert.equal(view.requests.length, 0);
});

test('Cloud marks its key as required and distinguishes verified edits from the key saved for reports', async t => {
  const initial = { provider: 'ollama', baseUrl: 'https://ollama.com', model: 'cloud-model', apiKey: 'previous-cloud-key' };
  const view = await settings(t, { initial, async list({ apiKey }) {
    if (!apiKey) throw new OllamaError('cloud-key-required');
    if (apiKey === 'rejected-test-key') throw new OllamaError('cloud-unauthorized');
    return ['cloud-model'];
  } });
  const label = 'Ollama Cloud API key (required)';
  assert.equal(view.requests.length, 0);
  assert.equal(view.input(label).props.secureTextEntry, true);
  assert.match(view.text(), /API key saved for reports/);
  assert.doesNotMatch(view.text(), /previous-cloud-key|accepted the API key/);

  await view.edit(label, '');
  await view.press('Test Connection');
  assert.equal(view.alert(), new OllamaError('cloud-key-required').message);
  assert.match(view.text(), /Reports still use the saved key/);
  assert.equal(view.button('Save Ollama Settings').props.disabled, true);

  await view.edit(label, 'rejected-test-key');
  await view.press('Test Connection');
  assert.equal(view.alert(), new OllamaError('cloud-unauthorized').message);
  assert.match(view.text(), /API key pending save/);
  assert.doesNotMatch(view.text(), /accepted the API key|rejected-test-key/);
  assert.equal(view.button('Save Ollama Settings').props.disabled, true);
  assert.deepEqual(view.stored(), initial);

  await view.edit(label, 'replacement-cloud-key');
  await view.press('Test Connection');
  assert.match(view.text(), /Ollama Cloud accepted the API key/);
  assert.match(view.text(), /Save Ollama Settings to use this connection in reports/);
  assert.match(view.text(), /Reports still use the saved key/);
  assert.doesNotMatch(view.text(), /replacement-cloud-key/);
  assert.deepEqual(view.stored(), initial);

  await view.press('Save Ollama Settings');
  assert.deepEqual(view.stored(), { ...initial, apiKey: 'replacement-cloud-key' });
  assert.match(view.text(), /API key saved for reports/);
  assert.doesNotMatch(view.text(), /pending save|still use the saved key|use this connection in reports/);
});

test('OpenRouter verifies its own key, makes free models visible, and activates only after saving', async t => {
  const catalog = ['openrouter/free', 'test/free-demo:free', ...Array.from({ length: 45 }, (_, i) => `test/paid-model-${i}`)];
  const view = await settings(t, { initial: savedConfig, listOpenRouter: async () => catalog });
  await view.navigate('openrouter');
  assert.match(view.text(), /OpenRouter and its model provider.*Free models have usage limits/);
  assert.equal(view.input('Ollama server URL'), undefined);
  const key = 'OpenRouter API key (required)';
  assert.equal(view.input(key).props.secureTextEntry, true);
  assert.equal(view.input(key).props.value, '');
  await view.press('Test Connection');
  assert.match(view.alert(), /Enter an OpenRouter API key/);
  assert.equal(view.openRouterRequests.length, 0);

  await view.edit(key, '  new-router-token  ');
  await view.press('Test Connection');
  assert.equal(view.openRouterRequests[0].apiKey, 'new-router-token');
  assert.equal(view.requests.length, 0);
  assert.equal(view.active(), 'ollama');
  assert.equal(view.stored('openrouter'), null);
  const modelPicker = () => view.picker('openrouter-model-picker');
  const options = () => modelPicker().findAllByType('PickerItem').map(node => node.props);
  assert.equal(modelPicker().props.selectedValue, 'openrouter/free');
  assert.deepEqual(options().slice(1, 3).map(({ label }) => label), ['openrouter/free (Free)', 'test/free-demo:free (Free)']);
  assert.ok(options().length < catalog.length);
  await view.edit('Search OpenRouter models', 'PAID-MODEL-44');
  assert.deepEqual(options().slice(1).map(({ value }) => value), ['openrouter/free', 'test/paid-model-44']);
  assert.equal(modelPicker().props.selectedValue, 'openrouter/free');
  await view.press('Save OpenRouter Settings');
  assert.match(view.text(), /OpenRouter settings saved/);
  assert.equal(view.active(), 'openrouter');
  assert.deepEqual(view.stored('openrouter'), { ...savedOpenRouter, apiKey: 'new-router-token' });
  assert.deepEqual(view.stored(), savedConfig);
});

test('leaving a provider cancels model discovery and the next screen loads only its own credential', async t => {
  let finish;
  const view = await settings(t, { initial: savedConfig, other: savedOpenRouter, list: () => new Promise(resolve => { finish = resolve; }) });
  await view.press('Test Connection');
  assert.ok(view.button('Cancel Test'));
  await view.navigate('providers');
  assert.equal(view.requests[0].signal.aborted, true);
  await view.navigate('openrouter');
  assert.equal(view.input('OpenRouter API key (required)').props.value, 'router-token');
  await act(async () => finish(['stale-ollama-model']));
  assert.equal(view.picker('openrouter-model-picker'), undefined);
  assert.equal(view.openRouterRequests.length, 0);
  assert.equal(view.active(), 'ollama');
});

test('thinking defaults off and a saved provider can change it without re-testing its connection', async t => {
  const view = await settings(t, { initial: savedOpenRouter, other: savedConfig });
  const save = 'Save OpenRouter Settings';
  assert.equal(view.thinkingSwitch().props.label, 'Thinking Mode');
  assert.equal(view.thinkingSwitch().props.value, false);
  assert.equal(view.button(save).props.disabled, true);

  await view.changeThinking(true);
  assert.equal(view.button(save).props.disabled, false);
  await view.press(save);
  assert.deepEqual(view.stored('openrouter'), { ...savedOpenRouter, thinking: true });
  await view.navigate('ollama');
  assert.equal(view.thinkingSwitch().props.value, false);
  await view.navigate('openrouter');
  assert.equal(view.thinkingSwitch().props.value, true);

  await view.changeThinking(false);
  await view.press(save);
  assert.deepEqual(view.stored('openrouter'), savedOpenRouter);
  await view.edit('OpenRouter API key (required)', '');
  await view.changeThinking(true);
  assert.equal(view.button(save).props.disabled, true);
  await view.press(save);
  assert.deepEqual(view.stored('openrouter'), savedOpenRouter);
  assert.equal(view.openRouterRequests.length, 0);
});

test('the report output token limit defaults per provider, validates before saving, and can be reset', async t => {
  const view = await settings(t, { initial: savedOpenRouter, other: savedConfig });
  const label = 'Output Token Limit';
  const save = 'Save OpenRouter Settings';
  assert.equal(view.input(label).props.value, '1024');
  await view.edit(label, '4096');
  assert.equal(view.button(save).props.disabled, false);
  await view.press(save);
  assert.deepEqual(view.stored('openrouter'), { ...savedOpenRouter, outputTokenLimit: 4096 });
  await view.navigate('ollama');
  assert.equal(view.input(label).props.value, '1024');
  await view.navigate('openrouter');
  assert.equal(view.input(label).props.value, '4096');

  for (const invalid of ['0', '-1', '1.5', '1e3', '9007199254740992']) {
    await view.edit(label, invalid);
    assert.equal(view.alert(), 'Enter a positive whole number.');
    assert.equal(view.button(save).props.disabled, true);
    await view.press(save);
    assert.equal(view.stored('openrouter').outputTokenLimit, 4096);
  }

  await view.edit(label, '');
  assert.equal(view.button(save).props.disabled, false);
  await view.press(save);
  assert.deepEqual(view.stored('openrouter'), savedOpenRouter);
  assert.equal(view.input(label).props.value, '1024');
  assert.equal(view.openRouterRequests.length, 0);

  await view.edit('OpenRouter API key (required)', 'untested-key');
  await view.edit(label, '2048');
  assert.equal(view.button(save).props.disabled, true);
  await view.press(save);
  assert.deepEqual(view.stored('openrouter'), savedOpenRouter);
});

test('saved providers activate explicitly and can be removed independently', async t => {
  const view = await settings(t, { initial: savedConfig, other: savedOpenRouter });
  await view.navigate('openrouter');
  assert.equal(view.active(), 'ollama');
  await view.press('Use Saved OpenRouter Settings');
  assert.equal(view.active(), 'openrouter');
  assert.match(view.text(), /OpenRouter is active for reports/);
  assert.deepEqual(view.stored(), savedConfig);
  await view.press('Remove OpenRouter Settings');
  assert.equal(view.removalPrompts[0][0], 'Remove OpenRouter settings?');
  await view.respondToRemoval('dismiss');
  assert.deepEqual(view.stored('openrouter'), savedOpenRouter);
  assert.equal(view.active(), 'openrouter');
  await view.press('Remove OpenRouter Settings');
  await view.respondToRemoval('destructive');
  assert.equal(view.active(), null);
  assert.equal(view.stored('openrouter'), null);
  assert.deepEqual(view.stored(), savedConfig);
  await view.navigate('ollama');
  await view.press('Use Saved Ollama Settings');
  assert.equal(view.active(), 'ollama');
  assert.match(view.text(), /Ollama is active for reports/);
  assert.equal(view.requests.length + view.openRouterRequests.length, 0);
});

test('Settings shows one linked AI Provider row and both navigation levels update after a saved change', async t => {
  const view = await settings(t, { initial: savedConfig, other: savedOpenRouter });
  const home = await view.mountTable('settings');
  const providers = await view.mountTable('providers');

  assert.deepEqual(home.rows().map(({ label, href, value }) => ({ label, href, value })), [
    { label: 'AI Provider', href: '/(tabs)/settings/ai-provider', value: 'Ollama' },
  ]);
  assert.equal(providers.screen().title, 'AI Provider');
  assert.equal(providers.screen().description, null);
  assert.equal(providers.screen().automaticallyAdjustKeyboardInsets, false);
  assert.deepEqual(providers.rows().map(({ label, href, selected }) => ({ label, href, selected })), [
    { label: 'Ollama', href: '/(tabs)/settings/ai-provider/ollama', selected: true },
    { label: 'OpenRouter', href: '/(tabs)/settings/ai-provider/openrouter', selected: false },
    { label: 'Custom', href: '/(tabs)/settings/ai-provider/custom', selected: false },
  ]);

  await view.navigate('openrouter');
  assert.equal(home.rows()[0].value, 'Ollama');
  await view.press('Test Connection');
  await view.press('Save OpenRouter Settings');
  assert.equal(home.rows()[0].value, 'OpenRouter');
  assert.deepEqual(providers.rows().map(row => row.selected), [false, true, false]);
  assert.equal(providers.rows()[1].value, 'Active');

  await view.press('Remove OpenRouter Settings');
  await view.respondToRemoval('destructive');
  assert.equal(home.rows()[0].value, 'Not configured');
  assert.deepEqual(providers.rows().map(row => row.selected), [false, false, false]);
  assert.equal(view.requests.length, 0);
  assert.equal(view.openRouterRequests.length, 1);
});

test('Custom settings test the exact model and invalidate verification when the draft changes', async t => {
  let resolveFirstTest;
  const view = await settings(t, { initial: savedConfig, testCustom() {
    if (view.customRequests.length === 1) return new Promise(resolve => { resolveFirstTest = resolve; });
  } });
  const key = 'API key (optional)';
  const save = 'Save Custom Settings';
  const baseUrl = 'https://provider.example.test/v1';
  await view.navigate('custom');
  assert.ok(view.input(key).props.secureTextEntry);
  assert.equal(view.button(save).props.disabled, true);
  await view.edit('API URL', baseUrl);
  await view.edit(key, 'fixture-key');
  await view.edit('Model', 'first-model');
  await view.changeThinking(true);
  await view.edit('Output Token Limit', '0');
  await view.press('Test Connection');
  assert.deepEqual(view.customRequests[0].config, { baseUrl, apiKey: 'fixture-key', model: 'first-model' });
  await view.edit('Model', ' second-model ');
  assert.equal(view.customRequests[0].signal.aborted, true);
  await act(async () => resolveFirstTest());
  assert.equal(view.button(save).props.disabled, true);
  await view.press('Test Connection');
  assert.equal(view.customRequests[1].config.model, 'second-model');
  assert.match(view.text(), /The model responded successfully/);
  assert.equal(view.picker('custom-model-picker'), undefined);
  assert.equal(view.button(save).props.disabled, true);
  await view.edit('Output Token Limit', '2048');
  await view.press(save);
  assert.deepEqual(view.stored('custom'), {
    provider: 'custom', baseUrl, apiKey: 'fixture-key', model: 'second-model', thinking: true, outputTokenLimit: 2048,
  });
  assert.deepEqual(view.stored(), savedConfig);
  assert.equal(view.active(), 'custom');
  const home = await view.mountTable('settings');
  assert.equal(home.rows()[0].value, 'Custom');

  await view.edit('API URL', 'https://other.example.test/v1');
  assert.equal(view.input(key).props.value, '');
  assert.equal(view.button(save).props.disabled, true);
  assert.equal(view.stored('custom').baseUrl, baseUrl);
});

test('AI Provider status reports loading and an unavailable record without breaking its navigation row', async t => {
  let reject;
  const pending = new Promise((_, rejectStatus) => { reject = rejectStatus; });
  const view = await settings(t, { readStatus: () => pending });
  const home = await view.mountTable('settings');
  assert.equal(home.rows()[0].value, 'Loading…');
  await act(async () => reject(new Error('Storage is unavailable.')));
  assert.equal(home.rows()[0].value, 'Unavailable');
  assert.equal(home.rows()[0].href, '/(tabs)/settings/ai-provider');
});

test('unreadable settings show their read error without save or remove controls', async t => {
  const view = await settings(t, { async read() { throw new Error('storage unexpectedly unavailable'); } });
  assert.match(view.alert(), /Could not load the saved Ollama settings/);
  assert.equal(view.button('Remove Ollama Settings'), undefined);
  assert.equal(view.button('Save Ollama Settings'), undefined);
});
