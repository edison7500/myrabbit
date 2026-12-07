const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
const native = { ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', Text: 'Text', StyleSheet: { create: value => value } };
const site = { id: '1', name: 'Example', domain: 'example.test', organization: 'Org' };
const connection = 'https://analytics.test';
const profile = { baseUrl: connection, mode: 'self-host', connectionId: 'saved-connection' };

async function startup(session, {
  loadCatalog = async () => ({ sites: [], lastSyncedAtMs: null }), sync = async () => [], select,
} = {}) {
  const routes = []; const chosen = [];
  const router = { push: path => routes.push(path) };
  const load = createLoader({
    'expo-router': { Redirect: 'Redirect', useRouter: () => router, useFocusEffect: callback => React.useEffect(callback, [callback]) },
    'react-native': native,
    '@/components/screen': { Screen: 'Screen' },
    '@/storage/selected-site': { loadSiteCatalog: loadCatalog },
    '@/stores/session': { useSession: () => {
      const [site, setSite] = React.useState(session.site);
      const selectSite = React.useCallback(async next => {
        chosen.push(next.id);
        if (select) await select(next);
        setSite(next);
      }, []);
      return {
        connectionId: session.serverUrl ? profile.connectionId : null,
        connections: session.serverUrl ? [profile] : [],
        ...session, site, selectSite, syncSiteCatalog: sync,
      };
    } },
  });
  const Screen = load('src/features/onboarding/startup-screen.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Screen)); });
  return { tree, routes, chosen, async unmount() { await act(async () => tree.unmount()); } };
}

test('startup waits for readiness and Add connection opens the connection form directly', async () => {
  const view = await startup({ ready: false, serverUrl: null, site: null });
  assert.deepEqual(view.routes, []);
  assert.ok(view.tree.root.findByType('ActivityIndicator'));
  await view.unmount();
  const ready = await startup({ ready: true, serverUrl: null, site: null });
  assert.deepEqual(ready.routes, []);
  assert.equal(ready.tree.root.findByType('Text').props.children, 'Add connection');
  await act(async () => ready.tree.root.findByType('Pressable').props.onPress());
  assert.deepEqual(ready.routes, [{ pathname: '/connection-form', params: { action: 'add' } }]);
  await ready.unmount();
});

test('startup offers saved connections when there is no active connection', async () => {
  const view = await startup({ ready: true, serverUrl: null, site: null, connections: [profile] }, {
    loadCatalog: () => assert.fail('choose a connection before reading its sites'),
    sync: () => assert.fail('choose a connection before discovering sites'),
  });
  assert.equal(view.tree.root.findByType('Text').props.children, 'Connection setup');
  await act(async () => view.tree.root.findByType('Pressable').props.onPress());
  assert.deepEqual(view.routes, ['/connect']);
  await view.unmount();
});

test('an empty server keeps connection setup and site management available in the modal', async () => {
  const view = await startup({ ready: true, serverUrl: connection, site: null }, {
    loadCatalog: async () => ({ sites: [], lastSyncedAtMs: 1000 }),
    sync: () => assert.fail('an empty synced catalog must not fetch on startup'),
  });
  assert.deepEqual(view.routes, []);
  assert.equal(view.tree.root.findByType('Screen').props.title, 'No sites yet');
  const setup = view.tree.root.findAllByType('Pressable').find(node => node.findByType('Text').props.children === 'Connection setup');
  const manage = view.tree.root.findAllByType('Pressable').find(node => node.findByType('Text').props.children === 'Manage sites');
  await act(async () => setup.props.onPress());
  await act(async () => manage.props.onPress());
  assert.deepEqual(view.routes, ['/connect', '/sites']);
  await view.unmount();
});

test('a restored selected site goes to Dashboard without another discovery request or modal', async () => {
  const view = await startup({ ready: true, serverUrl: connection, site }, {
    loadCatalog: () => assert.fail('already selected'),
    sync: () => assert.fail('already selected'),
  });
  assert.deepEqual(view.routes, []);
  assert.equal(view.tree.root.findByType('Redirect').props.href, '/(tabs)/overview');
  await view.unmount();
});

test('after saving, startup selects the first accessible site for the active connection', async () => {
  const view = await startup({ ready: true, serverUrl: connection, site: null }, {
    sync: async id => {
      assert.equal(id, profile.connectionId);
      return [site, { ...site, id: '2' }];
    },
  });
  assert.deepEqual(view.chosen, ['1']);
  assert.equal(view.tree.root.findByType('Redirect').props.href, '/(tabs)/overview');
  assert.deepEqual(view.routes, []);
  await view.unmount();
});

test('startup selects the first local site without fetching and accepts a migrated site snapshot', async () => {
  const view = await startup({ ready: true, serverUrl: connection, site: null }, {
    loadCatalog: async id => {
      assert.equal(id, profile.connectionId);
      return { sites: [site], lastSyncedAtMs: null };
    },
    sync: () => assert.fail('a usable local snapshot must open the Dashboard without discovery'),
  });
  assert.deepEqual(view.chosen, [site.id]);
  assert.equal(view.tree.root.findByType('Redirect').props.href, '/(tabs)/overview');
  await view.unmount();
});

test('startup Refresh sites syncs a previously synced empty catalog on demand', async () => {
  let calls = 0;
  const view = await startup({ ready: true, serverUrl: connection, site: null }, {
    loadCatalog: async () => ({ sites: [], lastSyncedAtMs: 1000 }),
    sync: async () => { calls++; return [site]; },
  });
  assert.equal(calls, 0);
  const refresh = view.tree.root.findAllByType('Pressable').find(node => node.findByType('Text').props.children === 'Refresh sites');
  await act(async () => refresh.props.onPress());
  assert.equal(calls, 1);
  assert.deepEqual(view.chosen, [site.id]);
  assert.equal(view.tree.root.findByType('Redirect').props.href, '/(tabs)/overview');
  await view.unmount();
});

test('site discovery failures are distinct from empty lists and support retry', async () => {
  let calls = 0;
  const view = await startup({ ready: true, serverUrl: connection, site: null }, { sync: async () => {
    if (++calls === 1) throw new Error('Server unreachable');
    return [site];
  } });
  assert.equal(view.tree.root.findByType('Screen').props.title, 'Could not open Dashboard');
  assert.match(JSON.stringify(view.tree.toJSON()), /Server unreachable/);
  assert.deepEqual(view.chosen, []);
  const retry = view.tree.root.findAllByType('Pressable').find(node => node.findByType('Text').props.children === 'Try again');
  await act(async () => retry.props.onPress());
  assert.equal(calls, 2);
  assert.deepEqual(view.chosen, ['1']);
  assert.equal(view.tree.root.findByType('Redirect').props.href, '/(tabs)/overview');
  await view.unmount();
});

test('leaving the main page cancels discovery and prevents late site selection', async () => {
  let finish; let signal;
  const view = await startup({ ready: true, serverUrl: connection, site: null }, { sync: (_id, next) => {
    signal = next; return new Promise(resolve => { finish = resolve; });
  } });
  assert.equal(view.tree.root.findByType('ActivityIndicator').props.accessibilityLabel, 'Opening your Dashboard');
  await view.unmount();
  assert.equal(signal.aborted, true);
  await act(async () => finish([site]));
  assert.deepEqual(view.chosen, []);
});

test('failure to persist an automatic selection retains an actionable error state', async () => {
  const view = await startup({ ready: true, serverUrl: connection, site: null }, {
    loadCatalog: async () => ({ sites: [site], lastSyncedAtMs: 1000 }),
    select: async () => { throw new Error('Could not remember site'); },
  });
  assert.equal(view.tree.root.findByType('Screen').props.title, 'Could not open Dashboard');
  assert.match(JSON.stringify(view.tree.toJSON()), /Could not remember site/);
  assert.equal(view.tree.root.findAllByType('Redirect').length, 0);
  await view.unmount();
});

async function settings(currentSite) {
  const events = [];
  const Stack = Object.assign(({ children, ...props }) => React.createElement('Stack', props, children), { Screen: 'StackScreen' });
  const load = createLoader({
    'expo-router': { useNavigation: path => { assert.equal(path, '/'); return { canGoBack: () => true, goBack: () => events.push('close-parent') }; }, useRouter: () => ({ dismissTo: path => events.push(path) }) },
    'expo-router/stack': { Stack },
    'lucide-react-native': { X: 'X' },
    'react-native': native,
    '@/stores/session': { useSession: () => ({ ready: true, site: currentSite }) },
  });
  const Layout = load('src/features/settings/settings-modal-layout.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Layout)); });
  return { tree, events, async unmount() { await act(async () => tree.unmount()); } };
}

test('settings uses card navigation inside a single modal, with Close targeting the outer stack', async () => {
  const view = await settings(site);
  const stack = view.tree.root.findByType('Stack');
  assert.equal(stack.props.screenOptions.presentation, 'card');
  assert.equal(stack.props.screenOptions.orientation, 'portrait');
  const screens = view.tree.root.findAllByType('StackScreen');
  assert.deepEqual(screens.filter(node => node.props.name).map(node => node.props.name), ['connect', 'connection-form', 'sites']);
  let close;
  await act(async () => { close = create(stack.props.screenOptions.headerRight()); });
  await act(async () => close.root.findByType('Pressable').props.onPress());
  assert.deepEqual(view.events, ['close-parent']);
  await act(async () => close.unmount());
  await view.unmount();
});

test('closing settings without a selected site returns to startup and prevents interactive dismissal to a guarded dashboard', async () => {
  const view = await settings(null);
  const stack = view.tree.root.findByType('Stack');
  assert.equal(view.tree.root.findAllByType('StackScreen')[0].props.options.gestureEnabled, false);
  let close;
  await act(async () => { close = create(stack.props.screenOptions.headerRight()); });
  await act(async () => close.root.findByType('Pressable').props.onPress());
  assert.deepEqual(view.events, ['/']);
  await act(async () => close.unmount());
  await view.unmount();
});

test('the Settings tab registers Theme, Language, and each AI provider as stack destinations', async () => {
  const load = createLoader({
    'expo-router/stack': { Stack: { Screen: 'StackScreen' } },
    '@/components/tab-stack': { TabStack: 'TabStack' },
  });
  const { default: Layout, unstable_settings } = load('src/app/(tabs)/settings/_layout.tsx');
  let tree;
  await act(async () => { tree = create(React.createElement(Layout)); });
  assert.equal(unstable_settings.initialRouteName, 'index');
  assert.equal(tree.root.findByType('TabStack').props.title, 'Settings');
  assert.deepEqual(tree.root.findAllByType('StackScreen').map(({ props }) => [props.name, props.options?.title]), [
    ['index', undefined], ['theme', 'Theme'], ['language', 'Language'], ['ai-provider/index', 'AI Provider'],
    ['ai-provider/ollama', 'Ollama'], ['ai-provider/openrouter', 'OpenRouter'], ['ai-provider/custom', 'Custom'],
  ]);
  await act(async () => tree.unmount());
});

test('choosing a language updates the Settings row, selected option, and navigation titles', async t => {
  const writes = [];
  let writeFails = true;
  const load = createLoader({
    'expo-router/stack': { Stack: { Screen: 'StackScreen' } },
    'lucide-react-native': { Languages: 'Languages' },
    'react-native': native,
    '@/components/screen': { Screen: 'Screen' },
    '@/components/settings-table': { SettingsTable: 'SettingsTable' },
    '@/components/tab-stack': { TabStack: 'TabStack' },
    '@/storage/language': {
      loadLanguage: async () => 'en',
      saveLanguage: async language => {
        if (writeFails) throw new Error('Storage unavailable');
        writes.push(language);
      },
    },
  });
  const { LanguageProvider } = load('src/stores/language-provider.tsx');
  const { LanguageSettings, LanguageSettingsScreen } = load('src/features/settings/language-settings.tsx');
  const Layout = load('src/app/(tabs)/settings/_layout.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(LanguageProvider, null,
    React.createElement(Layout), React.createElement(LanguageSettings), React.createElement(LanguageSettingsScreen))); });
  t.after(() => act(async () => tree.unmount()));

  const tables = () => tree.root.findAllByType('SettingsTable');
  const getLink = () => tables()[0].props.rows[0];
  const options = () => tables()[1].props.rows;
  const choose = async label => act(async () => options().find(row => row.label === label).onPress());
  const title = () => tree.root.findByType('TabStack').props.title;
  assert.equal(getLink().href, '/(tabs)/settings/language');
  assert.equal(getLink().value, 'English');

  await choose('简体中文');
  assert.equal(tree.root.findByProps({ accessibilityRole: 'alert' }).props.children, 'Could not save your language. Try again.');
  assert.equal(getLink().value, 'English');
  writeFails = false;
  await choose('简体中文');
  assert.equal(title(), '设置');
  assert.equal(tree.root.findByType('Screen').props.title, '语言');
  assert.equal(tree.root.findByProps({ name: 'language' }).props.options.title, '语言');
  assert.equal(getLink().label, '语言');
  assert.equal(getLink().value, '简体中文');
  assert.equal(options().find(row => row.selected).label, '简体中文');
  assert.equal(tree.root.findAllByProps({ accessibilityRole: 'alert' }).length, 0);

  await choose('English');
  assert.equal(title(), 'Settings');
  assert.equal(options().find(row => row.selected).label, 'English');
  assert.deepEqual(writes, ['zh-Hans', 'en']);
});
