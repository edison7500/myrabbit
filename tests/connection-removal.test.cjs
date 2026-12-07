const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });
const config = { mode: 'self-host', baseUrl: 'https://analytics.test', apiKey: 'secret' };
const localId = 'a'.repeat(32);
const site = { id: '1', name: 'Example', domain: 'example.test', organization: 'Org' };

test('native connection removal deletes only the targeted SecureStore entry without calling Rybbit', async () => {
  const secure = new Map();
  const metadata = new Map();
  global.fetch = () => assert.fail('removal must not contact Rybbit');
  const load = createLoader({
    'expo-secure-store': {
      setItemAsync: async (key, value) => { secure.set(key, value); },
      getItemAsync: async key => secure.get(key) ?? null,
      deleteItemAsync: async key => { secure.delete(key); },
    },
    '@react-native-async-storage/async-storage': {
      getItem: async key => metadata.get(key) ?? null,
      setItem: async (key, value) => { metadata.set(key, value); },
    },
  });
  const storage = load('src/storage/connection.ts');
  const first = await storage.saveConnection(config);
  const second = await storage.saveConnection({ ...config, apiKey: 'second-credential' });
  await storage.clearConnection(first.activeConnectionId);
  assert.equal(await storage.loadConnection(first.activeConnectionId), null);
  assert.equal((await storage.loadConnection()).apiKey, 'second-credential');
  assert.deepEqual([...secure.keys()], ['myrabbit.connection.' + second.activeConnectionId]);
});

async function session({ selectionError = false, credentialError = false,
  discover = async () => assert.fail('unexpected site discovery') } = {}) {
  let observed;
  const events = [];
  const loadStorage = createLoader();
  const storage = loadStorage('src/storage/connection.web.ts');
  const cache = loadStorage('src/storage/selected-site.web.ts');
  const initial = await storage.saveConnection(config);
  const load = createLoader({
    '@/storage/selected-site': {
      ...cache,
      async removeSiteCatalog(id) {
        events.push('catalog');
        if (selectionError) throw new Error('site database unavailable');
        return cache.removeSiteCatalog(id);
      },
    },
    '@/storage/date-range': { loadDateRange: async () => ({ preset: 'today' }), saveDateRange: async () => {} },
    '@/features/widgets/widget-sync': { setWidgetDateRange() {}, setWidgetContext() {} },
    '@/api/rybbit/client': { getSitesForConnection: discover },
    '@/storage/connection': {
      ...storage, async clearConnection(id) {
        events.push('credentials');
        if (credentialError) throw new Error('SecureStore unavailable');
        return storage.clearConnection(id);
      },
    },
  });
  await cache.replaceSiteCatalog(initial.activeConnectionId, [site]);
  await cache.saveSelectedSite(initial.activeConnectionId, site);
  const { SessionProvider, useSession } = load('src/stores/session.tsx');
  function Probe() { observed = useSession(); return null; }
  let tree;
  await act(async () => { tree = create(React.createElement(SessionProvider, null, React.createElement(Probe))); });
  return { get current() { return observed; }, events, cache, storage, async unmount() { await act(async () => tree.unmount()); } };
}

test('removing the active connection clears its credentials, selection, analytics context and filters locally', async () => {
  global.fetch = () => assert.fail('must not send a DELETE or any other server request');
  const view = await session();
  const id = view.current.connectionId;
  await act(async () => view.current.selectFilters([{ parameter: 'country', type: 'equals', value: ['US'] }]));
  await act(async () => view.current.removeConnection(id));
  assert.deepEqual(view.events, ['credentials', 'catalog']);
  assert.equal(view.current.serverUrl, null);
  assert.equal(view.current.connectionId, null);
  assert.equal(view.current.site, null);
  assert.equal(view.current.analyticsContext, null);
  assert.deepEqual(view.current.filters, []);
  assert.deepEqual(view.current.connections, []);
  assert.deepEqual((await view.cache.loadSiteCatalog(id)).sites, []);
  await view.unmount();
});

test('credential removal failure retains the connection and its cached sites for retry', async t => {
  const view = await session({ credentialError: true }); t.after(view.unmount);
  const id = view.current.connectionId;
  await act(async () => assert.rejects(view.current.removeConnection(id), /unavailable/));
  assert.equal(view.current.connectionId, id);
  assert.deepEqual(view.current.site, site);
  assert.deepEqual((await view.cache.loadSiteCatalog(id)).sites, [site]);
  assert.deepEqual(view.events, ['credentials']);
});

test('a failed cache cleanup never reopens a removed connection', async t => {
  const view = await session({ selectionError: true }); t.after(view.unmount);
  const id = view.current.connectionId;
  await act(async () => view.current.removeConnection(id));
  assert.deepEqual(view.current.connections, []);
  assert.equal(view.current.analyticsContext, null);
  assert.equal(await view.storage.loadConnection(id), null);
  assert.deepEqual(view.events, ['credentials', 'catalog']);
});

test('adding and switching preserves separate selections and keys even for the same server', async t => {
  const view = await session(); t.after(view.unmount);
  const firstId = view.current.connectionId;
  const second = { ...config, apiKey: 'second-credential' };
  await act(async () => view.current.saveConnection(second));
  const secondId = view.current.connectionId;
  assert.notEqual(firstId, secondId);
  assert.equal(view.current.site, null);
  assert.equal(view.current.connections.length, 2);
  assert.doesNotMatch(JSON.stringify(view.current), /secret|second-credential/);
  const secondSite = { ...site, id: '2', domain: 'second.test' };
  await view.cache.replaceSiteCatalog(secondId, [secondSite]);
  await act(async () => view.current.selectSite(secondSite));
  await act(async () => view.current.switchConnection(firstId));
  assert.deepEqual(view.current.site, site);
  assert.equal((await view.storage.loadConnection()).apiKey, config.apiKey);
  await act(async () => view.current.switchConnection(secondId));
  assert.deepEqual(view.current.site, secondSite);
  assert.equal((await view.storage.loadConnection()).apiKey, second.apiKey);

  await act(async () => view.current.removeConnection(firstId));
  assert.deepEqual(view.current.connections.map(profile => profile.connectionId), [secondId]);
  assert.equal(view.current.connectionId, secondId);
  assert.deepEqual(view.current.site, secondSite);
  assert.equal(await view.storage.loadConnection(firstId), null);
  assert.deepEqual((await view.cache.loadSiteCatalog(firstId)).sites, []);
  assert.deepEqual((await view.cache.loadSiteCatalog(secondId)).sites, [secondSite]);
});

test('editing a targeted inactive connection leaves the other profile and its selection intact', async t => {
  const view = await session(); t.after(view.unmount);
  const firstId = view.current.connectionId;
  const second = { ...config, baseUrl: 'https://second.test', apiKey: 'second-credential' };
  await act(async () => view.current.saveConnection(second));
  const secondId = view.current.connectionId;
  const secondSite = { ...site, id: '2' };
  await view.cache.replaceSiteCatalog(secondId, [secondSite]);
  await act(async () => view.current.selectSite(secondSite));

  const edited = { ...config, apiKey: 'updated-credential' };
  await act(async () => view.current.saveConnection(edited, firstId));
  assert.equal(view.current.connections.length, 2);
  assert.equal(view.current.site, null);
  assert.notEqual(view.current.connectionId, firstId);
  assert.equal(await view.storage.loadConnection(firstId), null);
  assert.equal((await view.storage.loadConnection()).apiKey, edited.apiKey);
  await act(async () => view.current.switchConnection(secondId));
  assert.equal(view.current.site.id, '2');
  assert.equal((await view.storage.loadConnection()).apiKey, second.apiKey);
});

test('choosing a site on another connection activates it with the chosen site even when IDs match', async t => {
  const view = await session(); t.after(view.unmount);
  const firstId = view.current.connectionId;
  const second = { ...config, apiKey: 'second-credential' };
  await act(async () => view.current.saveConnection(second));
  const secondId = view.current.connectionId;
  const secondSite = { ...site, name: 'Second site', domain: 'second.test' };
  await view.cache.replaceSiteCatalog(secondId, [secondSite]);
  await act(async () => view.current.selectSite(secondSite));
  const oldSelectSite = view.current.selectSite;
  await act(async () => view.current.selectSite(site, firstId));

  assert.equal(view.current.connectionId, firstId);
  assert.equal(view.current.analyticsContext.connectionId, firstId);
  assert.deepEqual(view.current.site, site);
  assert.equal((await view.storage.loadConnection()).apiKey, config.apiKey);
  await act(async () => assert.rejects(oldSelectSite(secondSite), /connection changed/));
  assert.deepEqual(view.current.site, site);

  await act(async () => view.current.selectSite(secondSite, secondId));
  assert.equal(view.current.connectionId, secondId);
  assert.deepEqual(view.current.site, secondSite);
});

test('manual sync preserves cached selection on failure and clears it after a confirmed empty list', async t => {
  let online = false;
  const view = await session({ discover: async () => {
    if (!online) throw new Error('Offline');
    return [];
  } });
  t.after(view.unmount);
  const id = view.current.connectionId;
  const signal = new AbortController().signal;
  const saved = await view.cache.loadSiteCatalog(id);
  await act(async () => assert.rejects(view.current.syncSiteCatalog(id, signal), /Offline/));
  assert.deepEqual(await view.cache.loadSiteCatalog(id), saved);
  assert.deepEqual(view.current.site, site);
  online = true;
  await act(async () => view.current.syncSiteCatalog(id, signal));
  const empty = await view.cache.loadSiteCatalog(id);
  assert.deepEqual(empty.sites, []);
  assert.ok(empty.lastSyncedAtMs !== null);
  assert.equal(view.current.site, null);
  assert.equal(await view.cache.loadSelectedSite(id), null);
});

test('a response sent before connection removal cannot recreate its cache', async t => {
  let respond;
  const view = await session({ discover: () => new Promise(resolve => { respond = resolve; }) });
  t.after(view.unmount);
  const id = view.current.connectionId;
  const result = view.current.syncSiteCatalog(id, new AbortController().signal);
  await act(async () => view.current.removeConnection(id));
  respond([site]);
  await assert.rejects(result, /no longer available/);
  assert.deepEqual((await view.cache.loadSiteCatalog(id)).sites, []);
});

const firstProfile = { connectionId: localId, mode: config.mode, baseUrl: config.baseUrl };
async function screen({ confirm = async () => true, removeConnection = async () => {}, switchConnection = async () => {},
  profiles = [firstProfile], sites = [site] } = {}) {
  const routes = []; let confirmations = 0;
  const router = { dismissTo: path => routes.push(path), navigate: path => routes.push(path), push: path => routes.push(path) };
  const native = Object.fromEntries(['View', 'Text', 'Pressable', 'ActivityIndicator'].map(name => [name, name]));
  native.StyleSheet = { create: value => value };
  native.FlatList = ({ data, renderItem, ListHeaderComponent, ListEmptyComponent, ListFooterComponent }) =>
    React.createElement('FlatList', null, ListHeaderComponent, data.map(item => React.createElement(React.Fragment, { key: item.id }, renderItem({ item }))), data.length ? null : ListEmptyComponent, ListFooterComponent);
  const load = createLoader({
    'react-native': native,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    'lucide-react-native': { Settings2: 'Settings2', Plus: 'Plus' },
    'expo-router': { Redirect: 'Redirect', useRouter: () => router, useFocusEffect: callback => React.useEffect(callback, [callback]) },
    '@/components/loading-skeleton': { LoadingSkeleton: 'LoadingSkeleton' },
    './site-row': { SiteRow: 'SiteRow' },
    '@/components/screen': { Screen: ({ children }) => React.createElement('Screen', null, children) },
    '@/features/sites/connection-row': { ConnectionRow: 'ConnectionRow' },
    '@/features/sites/confirm-connection-removal': { confirmConnectionRemoval: async url => { confirmations++; assert.ok(profiles.some(profile => profile.baseUrl === url)); return confirm(); } },
    '@/api/rybbit/client': { getSites: async () => sites },
    '@/stores/session': { useSession: () => ({ ready: true, serverUrl: config.baseUrl, site, connectionId: localId, connections: profiles,
      selectSite: async () => {}, removeConnection, switchConnection }) },
  });
  const Screen = load('src/features/onboarding/connections-screen.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Screen)); });
  return { tree, routes, get confirmations() { return confirmations; }, async unmount() { await act(async () => tree.unmount()); } };
}
const connectionRow = view => view.tree.root.findByType('ConnectionRow');

test('connection setup exposes saved connection removal separately from sites', async () => {
  const view = await screen();
  assert.equal(view.tree.root.findAllByType('SiteRow').length, 0);
  assert.equal(typeof connectionRow(view).props.onRemove, 'function');
  await view.unmount();
});

test('cancelled confirmation preserves the connection and does not navigate', async () => {
  const view = await screen({ confirm: async () => false, removeConnection: async () => assert.fail('must preserve credentials') });
  await act(async () => connectionRow(view).props.onRemove());
  assert.equal(view.confirmations, 1);
  assert.deepEqual(view.routes, []);
  await view.unmount();
});

test('confirmed local removal blocks duplicates and closes the modal only after completion', async () => {
  let finish; let calls = 0;
  global.fetch = () => assert.fail('must not contact Rybbit during removal');
  const view = await screen({ removeConnection: () => { calls++; return new Promise(resolve => { finish = resolve; }); } });
  await act(async () => { connectionRow(view).props.onRemove(); connectionRow(view).props.onRemove(); });
  assert.equal(view.confirmations, 1);
  assert.equal(calls, 1);
  assert.equal(connectionRow(view).props.removing, true);
  assert.equal(view.tree.root.findByProps({ accessibilityLabel: 'Add connection' }).props.disabled, true);
  assert.deepEqual(view.routes, []);
  await act(async () => finish());
  assert.deepEqual(view.routes, ['/']);
  await view.unmount();
});

test('local removal failures retain the screen with an error and allow retry', async () => {
  let calls = 0;
  const view = await screen({ removeConnection: async () => { calls++; throw new Error('disk failure'); } });
  await act(async () => connectionRow(view).props.onRemove());
  assert.deepEqual(view.routes, []);
  assert.match(JSON.stringify(view.tree.toJSON()), /Could not remove the saved connection/);
  assert.equal(connectionRow(view).props.disabled, false);
  await act(async () => connectionRow(view).props.onRemove());
  assert.equal(calls, 2);
  await view.unmount();
});

test('an empty server still exposes connection removal independently of site rows', async () => {
  const view = await screen({ sites: [] });
  assert.ok(connectionRow(view));
  assert.equal(view.tree.root.findAllByType('SiteRow').length, 0);
  await view.unmount();
});

test('the API client exposes no site-deletion operation', () => {
  const client = createLoader({ '@/storage/connection': { loadConnection: async () => config } })('src/api/rybbit/client.ts');
  assert.equal(client.deleteSite, undefined);
});

test('native confirmation explicitly describes local credentials and preserved server data', async () => {
  let alert;
  const { confirmConnectionRemoval } = createLoader({ 'react-native': { Alert: { alert: (...args) => { alert = args; } } } })('src/features/sites/confirm-connection-removal.ts');
  const result = confirmConnectionRemoval(config.baseUrl, english => english);
  assert.equal(alert[0], 'Remove saved connection?');
  assert.match(alert[1], /saved API URL and API key/);
  assert.match(alert[1], /on this device/);
  assert.match(alert[1], /sites and analytics data will be kept/);
  assert.doesNotMatch(alert[1], /secret/);
  alert[2][0].onPress();
  assert.equal(await result, false);
});

test('native confirmation localizes the removal prompt and keeps the server URL', async () => {
  let alert;
  const { confirmConnectionRemoval } = createLoader({ 'react-native': { Alert: { alert: (...args) => { alert = args; } } } })('src/features/sites/confirm-connection-removal.ts');
  const result = confirmConnectionRemoval(config.baseUrl, (_english, chinese) => chinese);
  assert.equal(alert[0], '移除已保存的连接？');
  assert.ok(alert[1].includes(config.baseUrl));
  assert.match(alert[1], /站点和分析数据会保留/);
  assert.match(alert[1], /此设备/);
  assert.equal(alert[2][0].text, '取消');
  assert.equal(alert[2][1].text, '移除连接');
  alert[2][1].onPress();
  assert.equal(await result, true);
});

test('the real site row is an ordinary dashboard control without destructive accessibility actions', async () => {
  const load = createLoader({
    'react-native': { Pressable: 'Pressable', View: 'View', Text: 'Text', ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: value => value } },
    'lucide-react-native': { ChevronRight: 'ChevronRight' },
    '@/components/site-icon': { SiteIcon: 'SiteIcon' },
  });
  const { SiteRow } = load('src/features/sites/site-row.tsx');
  let opens = 0; let tree;
  await act(async () => { tree = create(React.createElement(SiteRow, { site, serverUrl: config.baseUrl, current: true, selecting: false, disabled: false, onSelect: () => { opens++; } })); });
  const row = tree.root.findByType('Pressable');
  assert.equal(row.props.accessibilityActions, undefined);
  assert.equal(row.props.onAccessibilityAction, undefined);
  await act(async () => row.props.onPress());
  assert.equal(opens, 1);
  await act(async () => tree.unmount());
});

test('connection setup opens saved connection for editing and Add opens a blank form', async () => {
  const view = await screen();
  await act(async () => connectionRow(view).props.onEdit());
  await act(async () => view.tree.root.findByProps({ accessibilityLabel: 'Add connection' }).props.onPress());
  assert.deepEqual(view.routes, [
    { pathname: '/connection-form', params: { connectionId: localId } },
    { pathname: '/connection-form', params: { action: 'add' } },
  ]);
  await view.unmount();
});


test('the connection list renders all profiles and targets the specific row for switch and removal', async t => {
  const second = { ...firstProfile, connectionId: 'b'.repeat(32), baseUrl: 'https://second.test' };
  const switched = [];
  const removed = [];
  const view = await screen({
    profiles: [firstProfile, second], switchConnection: async id => { switched.push(id); },
    removeConnection: async id => { removed.push(id); },
  }); t.after(view.unmount);
  const [activeRow, secondRow] = view.tree.root.findAllByType('ConnectionRow');
  assert.equal(activeRow.props.current, true);
  assert.equal(secondRow.props.current, false);
  assert.equal(secondRow.props.serverUrl, second.baseUrl);
  await act(async () => secondRow.props.onRemove());
  assert.deepEqual(removed, [second.connectionId]);
  assert.deepEqual(view.routes, []);
  await act(async () => secondRow.props.onSwitch());
  assert.deepEqual(switched, [second.connectionId]);
  assert.deepEqual(view.routes, ['/']);
});
