const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

const first = { connectionId: 'first', baseUrl: 'https://first.test', mode: 'self-host' };
const second = { connectionId: 'second', baseUrl: 'https://second.test', mode: 'self-host' };
const connections = [first, second];
const firstSite = { id: '1', name: 'First site', domain: 'one.test', organization: 'Example' };
const secondSite = { ...firstSite, name: 'Second site', domain: 'two.test' };

const cachedSites = id => ({ sites: [id === first.connectionId ? firstSite : secondSite], lastSyncedAtMs: 1000 });
const emptyCatalog = { sites: [], lastSyncedAtMs: null };

async function openSitePicker({ loadCatalog = async id => cachedSites(id), sync, activeConnectionId = first.connectionId, selectSite } = {}) {
  const routes = [];
  const selections = [];
  let focused = true;
  const native = Object.fromEntries(['View', 'Text', 'Pressable', 'ActivityIndicator'].map(name => [name, name]));
  native.StyleSheet = { create: styles => styles };
  native.FlatList = function FlatList({ data, keyExtractor, renderItem, ListHeaderComponent, ListEmptyComponent, ListFooterComponent }) {
    return React.createElement('FlatList', { keys: data.map(keyExtractor) }, ListHeaderComponent,
      ...data.map(item => React.createElement(React.Fragment, { key: keyExtractor(item) }, renderItem({ item }))),
      data.length ? null : ListEmptyComponent, ListFooterComponent);
  };
  const session = {
    ready: true, connections, connectionId: activeConnectionId, site: activeConnectionId ? firstSite : null,
    async selectSite(site, id) {
      selections.push([site, id]);
      await selectSite?.(site, id);
    },
    syncSiteCatalog: sync ?? (() => assert.fail('cached catalogs must not fetch')),
  };
  const load = createLoader({
    'react-native': native,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    'lucide-react-native': { Settings2: 'Settings2' },
    'expo-router': {
      Redirect: 'Redirect',
      useFocusEffect: callback => {
        const active = focused;
        React.useEffect(() => active ? callback() : undefined, [active, callback]);
      },
      useRouter: () => ({ dismissTo: path => routes.push(path) }),
    },
    '@/components/loading-skeleton': { LoadingSkeleton: 'LoadingSkeleton' },
    '@/stores/session': { useSession: () => session },
    '@/storage/selected-site': { loadSiteCatalog: loadCatalog },
    './site-row': { SiteRow: 'SiteRow' },
  });
  const Screen = load('src/features/sites/site-selection-screen.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Screen)); });
  return {
    tree, routes, selections,
    async focus(active) {
      focused = active;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    async unmount() { await act(async () => tree.unmount()); },
  };
}

function refreshButton(view) {
  return view.tree.root.findAllByType('Pressable').find(node => node.findByType('Text').props.children === 'Refresh sites');
}

test('site picker uses cached catalogs on open and refocus and selects the exact connection when site IDs match', async t => {
  const view = await openSitePicker();
  t.after(view.unmount);
  const [active, other] = view.tree.root.findAllByType('SiteRow');
  assert.deepEqual(view.tree.root.findByType('FlatList').props.keys, ['first:1', 'second:1']);
  assert.equal(active.props.current, true);
  assert.equal(other.props.current, false);
  assert.equal(other.props.serverUrl, second.baseUrl);
  assert.equal(other.props.showServer, true);
  assert.equal(refreshButton(view).props.disabled, false);
  await view.focus(false);
  await view.focus(true);
  assert.deepEqual(view.tree.root.findByType('FlatList').props.keys, ['first:1', 'second:1']);
  await act(async () => view.tree.root.findAllByType('SiteRow')[1].props.onSelect());
  assert.deepEqual(view.selections, [[secondSite, second.connectionId]]);
  assert.deepEqual(view.routes, ['/(tabs)/overview']);
});

test('cached sites stay selectable while uncached connections load and failed sync can be retried explicitly', async t => {
  let rejectRequest;
  let calls = 0;
  const view = await openSitePicker({
    activeConnectionId: null,
    loadCatalog: async id => id === first.connectionId ? emptyCatalog : cachedSites(id),
    sync: async id => {
      if (id === second.connectionId) return [secondSite];
      if (++calls > 1) return [firstSite];
      return new Promise((_, reject) => { rejectRequest = reject; });
    },
  });
  t.after(view.unmount);
  const readyRow = view.tree.root.findByType('SiteRow');
  assert.equal(readyRow.props.site, secondSite);
  assert.equal(readyRow.props.disabled, false);
  await act(async () => rejectRequest(new Error('Connection timed out. Please try again.')));
  assert.equal(view.tree.root.findByType('SiteRow').props.site, secondSite);
  const error = view.tree.root.findByProps({ accessibilityRole: 'alert' });
  assert.match(error.props.children.join(''), /first\.test[\s\S]*Connection timed out/);
  await view.focus(false);
  await view.focus(true);
  assert.equal(calls, 1);
  assert.equal(view.tree.root.findByType('SiteRow').props.site, secondSite);
  await act(async () => refreshButton(view).props.onPress());
  assert.equal(calls, 2);
  assert.equal(view.tree.root.findAllByType('SiteRow').length, 2);
});

test('manual refresh preserves cached rows during loading and partial failure, including a previously synced empty catalog', async t => {
  let finishFirst;
  const requests = [];
  const view = await openSitePicker({
    loadCatalog: async id => id === first.connectionId ? cachedSites(id) : { sites: [], lastSyncedAtMs: 1000 },
    sync: async id => {
      requests.push(id);
      if (id === second.connectionId) return [secondSite];
      return new Promise((_, reject) => { finishFirst = reject; });
    },
  });
  t.after(view.unmount);
  assert.deepEqual(requests, []);
  assert.equal(view.tree.root.findByType('SiteRow').props.site, firstSite);
  await act(async () => refreshButton(view).props.onPress());
  assert.deepEqual(requests, [first.connectionId, second.connectionId]);
  assert.deepEqual(view.tree.root.findByType('FlatList').props.keys, ['first:1', 'second:1']);
  assert.ok(refreshButton(view).props.disabled);
  await act(async () => finishFirst(new Error('Connection timed out.')));
  assert.deepEqual(view.tree.root.findByType('FlatList').props.keys, ['first:1', 'second:1']);
  assert.equal(refreshButton(view).props.disabled, false);
});

test('a failed site selection retains the rows and allows the same site to be retried', async t => {
  let attempts = 0;
  const view = await openSitePicker({
    selectSite: async () => {
      if (++attempts === 1) throw new Error('could not save site');
    },
  });
  t.after(view.unmount);
  const otherRow = view.tree.root.findAllByType('SiteRow')[1];
  await act(async () => otherRow.props.onSelect());
  assert.equal(view.tree.root.findAllByType('SiteRow').length, 2);
  assert.match(view.tree.root.findByProps({ accessibilityRole: 'alert' }).props.children, /Could not remember this site/);
  assert.deepEqual(view.routes, []);
  await act(async () => otherRow.props.onSelect());
  assert.deepEqual(view.routes, ['/(tabs)/overview']);
});

test('leaving the site picker aborts discovery for every connection', async () => {
  const signals = [];
  const view = await openSitePicker({
    loadCatalog: async () => emptyCatalog,
    sync: async (_id, signal) => {
      signals.push(signal);
      return [];
    },
  });
  assert.equal(signals.length, 2);
  assert.ok(signals.every(signal => !signal.aborted));
  await view.unmount();
  assert.ok(signals.every(signal => signal.aborted));
});
