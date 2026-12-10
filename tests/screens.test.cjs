const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
const originalFetch = global.fetch;
const { lightColors: colors } = createLoader()('src/constants/theme.ts');
const createReportHistory = () => createLoader()('src/storage/ai-report-history.web.ts');
afterEach(() => { global.fetch = originalFetch; });
const native = Object.fromEntries(['View', 'Text', 'ScrollView', 'RefreshControl', 'Pressable', 'ActivityIndicator', 'TextInput', 'Modal'].map(name => [name, name]));
native.StyleSheet = { create: value => value };
native.useWindowDimensions = () => ({ width: 390, height: 844, scale: 3, fontScale: 1 });
function slot(value) { return React.isValidElement(value) || value == null ? value : React.createElement(value); }
native.FlatList = ({ data = [], renderItem, ListHeaderComponent, ListEmptyComponent, ListFooterComponent, ItemSeparatorComponent, ...props }) =>
  React.createElement('FlatList', props,
    slot(ListHeaderComponent),
    data.map((item, index) => React.createElement(React.Fragment, { key: item.value ?? index },
      renderItem({ item, index }),
      index < data.length - 1 ? slot(ItemSeparatorComponent) : null)),
    data.length ? null : slot(ListEmptyComponent),
    slot(ListFooterComponent));
const Picker = Object.assign(({ children, ...props }) => React.createElement('Picker', props, children), { Item: 'PickerItem' });
const icons = Object.fromEntries(['Users', 'Repeat2', 'Layers', 'CornerUpLeft', 'Timer', 'CalendarDays', 'ChartSpline', 'ChevronDown', 'ChevronRight', 'Globe', 'Link2', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Eye', 'EyeOff', 'ShieldCheck', 'Maximize2', 'Minimize2', 'FileText', 'Laptop', 'MousePointerClick', 'ChartNoAxesColumn', 'X', 'AppWindow', 'ArrowUpRight', 'Bot', 'Circle', 'CircleDot', 'Code2', 'Compass', 'Cpu', 'Flame', 'Gamepad2', 'Grid2X2', 'Mail', 'MessagesSquare', 'Monitor', 'MonitorSmartphone', 'Orbit', 'Play', 'Rss', 'ScanLine', 'Search', 'Shield', 'Smartphone', 'Tablet', 'Terminal', 'Tv', 'Watch'].map(name => [name, name]));
Object.assign(icons, { History: 'History', Sparkles: 'Sparkles' });
let exploreHeaderOptions = {};
const headerNavigation = { setOptions: options => { exploreHeaderOptions = { ...exploreHeaderOptions, ...options }; } };
const Link = ({ children, ...props }) => React.createElement('Link', props, children);
const baseMocks = { 'react-native': native, 'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', SafeAreaProvider: 'SafeAreaProvider', useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }, 'lucide-react-native': icons,
  'react-native-reanimated': { __esModule: true, default: { View: 'AnimatedView' }, useReducedMotion: () => false },
  'expo-status-bar': { StatusBar: 'StatusBar' },
  'expo-image': { Image: 'Image' },
  'expo/fetch': { fetch: (...args) => global.fetch(...args) },
  '@/components/settings-table': { SettingsTable: 'SettingsTable' },
  '@/storage/ai-report': { loadAiReportConfig: async () => null },
  './report-markdown': { ReportMarkdown: ({ text }) => React.createElement('Text', null, text) },
  'expo-router/react-navigation': { useHeaderHeight: () => 0 },
  '@/api/rybbit/favicon': {
    getFavicon: async () => { throw new Error('No site favicon in this fixture'); },
    getWebsiteFavicon: async () => { throw new Error('No site favicon in this fixture'); },
  },
  '@/api/rybbit/client': {
    getOverview: () => Promise.reject(new Error('Inject an overview loader in component tests.')),
    getPreviousOverview: async () => null,
    getTraffic: () => Promise.reject(new Error('Inject a traffic loader in component tests.')),
  },
  '@/api/rybbit/breakdown': {
    getBreakdown: async () => ({ items: [], totalCount: 0, page: 1, limit: 5, nextPage: null }),
    appendBreakdownPage: (current, page) => {
      const values = new Set(current.map(item => item.value));
      return [...current, ...page.items.filter(item => !values.has(item.value))];
    },
  },
  '@/api/rybbit/explore-charts': {
    ...createLoader({ '@/storage/connection': { loadConnection: async () => null } })('src/api/rybbit/explore-charts.ts'),
    getExploreRanking: async () => ({ items: [], totalCount: 0, nextPage: null }),
    getWeeklyTrend: async () => [],
  },
  'react-native-svg': { __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs', LinearGradient: 'LinearGradient', Line: 'Line', Path: 'Path', Stop: 'Stop', SvgXml: 'SvgXml' },
  'expo-router': { Link, useRouter: () => ({ push: () => {}, back: () => {} }), useNavigation: () => headerNavigation, useFocusEffect: callback => React.useEffect(callback, [callback]) },
  '@expo/ui': { Host: 'Host', Picker, RNHostView: 'RNHostView', BottomSheet: ({ isPresented, children }) => isPresented ? React.createElement('BottomSheet', null, children) : null, Row: 'Row', Spacer: 'Spacer', Text: 'NativeText' } };
function text(node) { return Array.isArray(node) ? node.map(text).join('') : typeof node === 'string' || typeof node === 'number' ? String(node) : node?.children?.map(text).join('') ?? ''; }
function deferred() { let resolve; let reject; const promise = new Promise((a,b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
function button(tree, label) { return tree.root.findAllByType('Pressable').find(node => text(node).includes(label)); }
function datePicker(tree) {
  if (exploreHeaderOptions.headerRight) {
    const control = exploreHeaderOptions.headerRight();
    return { props: { selectedValue: control.props.value.preset, onValueChange: preset => control.props.onChange({ preset }) } };
  }
  return tree.root.findAllByType('Picker').filter(node => React.Children.toArray(node.props.children).some(item => item.props.value === 'today')).at(-1);
}
function refreshControl(tree) { return tree.root.findAllByType('ScrollView').filter(node => node.props.refreshControl).at(-1).props.refreshControl; }
function dashboardSession(site) {
  return { useSession: () => {
    const [dateRange, selectDateRange] = React.useState({ preset: 'today' });
    const timeZone = 'UTC'; const filters = []; const serverUrl = 'https://example.test';
    const analyticsContext = React.useMemo(() => site ? { serverUrl, siteId: site.id, dateRange, timeZone, filters } : null, [dateRange]);
    return { site, dateRange, timeZone, filters, analyticsContext, selectDateRange, connectionId: 'fixture-connection' };
  } };
}
const saved = { mode: 'self-host', baseUrl: 'https://example.test', apiKey: 'test-key' };
const savedProfile = { mode: saved.mode, baseUrl: saved.baseUrl, connectionId: 'saved-connection' };

test('Dashboard publishes the current request and its matching comparison to widgets after both settle', async () => {
  const writes = [];
  const comparison = deferred();
  const overview = { users: 20, bounce_rate: 40 };
  const load = createLoader({ ...baseMocks,
    '@/stores/session': dashboardSession({ id: '1', name: 'Example', domain: 'example.test' }),
    '@/features/widgets/widget-sync': {
      currentWidgetRevision: () => 6,
      syncDashboardWidget: async result => writes.push(result),
    },
  });
  const { Dashboard } = load('src/features/overview/overview-screen.tsx');
  let tree;
  await act(async () => { tree = create(React.createElement(Dashboard, {
    loadOverview: async () => overview, loadPreviousOverview: () => comparison.promise,
  })); });
  assert.match(text(tree.toJSON()), /Unique Users/);
  assert.equal(writes.length, 0);
  const previous = { users: 10, bounce_rate: 50 };
  await act(async () => comparison.resolve(previous));
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].overview, overview);
  assert.deepEqual(writes[0].previous, previous);
  assert.equal(writes[0].context.siteId, '1');
  assert.equal(writes[0].widgetRevision, 6);
  assert.ok(writes[0].updatedAt >= writes[0].requestedAt);
  const signal = writes[0].signal;
  await act(async () => tree.unmount());
  assert.equal(signal.aborted, true);
});

test('Dashboard generates an Ollama report on demand and cancels it when metrics refresh', async () => {
  const requests = [];
  const response = deferred();
  const lateResponse = deferred();
  const paymentResponse = deferred();
  const responses = [response, lateResponse, paymentResponse];
  global.fetch = (url, options) => {
    requests.push({ url, ...options });
    return responses[requests.length - 1].promise;
  };
  const config = { provider: 'ollama', baseUrl: 'https://ollama.com', model: 'beam', apiKey: 'saved-ollama-key' };
  const load = createLoader({ ...baseMocks,
    '@/storage/ai-report': { loadAiReportConfig: async () => config },
    '@/storage/ai-report-history': createReportHistory(),
    '@/api/rybbit/client': { ...baseMocks['@/api/rybbit/client'], getOverview: async () => ({ users: 42, sessions: 58 }),
      getPreviousOverview: async () => ({ users: 40 }) },
    '@/stores/session': dashboardSession({ id: 'private-site', name: 'Private name', domain: 'private.example.test' }),
  });
  const { Dashboard } = load('src/features/overview/overview-screen.tsx');
  let tree;
  await act(async () => { tree = create(React.createElement(Dashboard, {
    loadOverview: async () => ({ users: 24, sessions: 30 }),
    loadPreviousOverview: async () => ({ users: 100 }),
  })); });
  assert.equal(requests.length, 0);
  assert.match(text(tree.toJSON()), /AI Report.*beam/);

  await act(async () => { button(tree, 'Generate report').props.onPress(); });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://ollama.com/api/chat');
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].headers.Authorization, 'Bearer saved-ollama-key');
  assert.doesNotMatch(requests[0].body, /private-site|private\.example\.test|Private name|saved-ollama-key/);
  const prompt = JSON.parse(JSON.parse(requests[0].body).messages[1].content);
  assert.deepEqual(prompt.current, { users: 42, sessions: 58 });
  assert.equal(prompt.currentPeriodInProgress, false);
  assert.deepEqual(prompt.comparison.metrics, { users: 40 });
  assert.match(text(tree.toJSON()), /Generating with Ollama/);

  const result = content => new Response(JSON.stringify({ done: true, message: { role: 'assistant', content } }));
  await act(async () => response.resolve(result('The site recorded 24 unique users so far.')));
  assert.match(text(tree.toJSON()), /24 unique users so far/);
  await act(async () => { button(tree, 'Generate again').props.onPress(); });
  assert.equal(requests.length, 2);
  assert.equal(requests[1].signal.aborted, false);
  await act(async () => refreshControl(tree).props.onRefresh());
  assert.equal(requests[1].signal.aborted, true);
  await act(async () => lateResponse.resolve(result('Stale report')));
  assert.doesNotMatch(text(tree.toJSON()), /Stale report/);
  assert.match(text(tree.toJSON()), /24 unique users so far/);
  assert.equal(requests.length, 2);
  await act(async () => { button(tree, 'Generate again').props.onPress(); });
  await act(async () => paymentResponse.resolve(Response.json({ error: 'upstream error text' }, { status: 402 })));
  assert.match(text(tree.toJSON()), /usage credits.*HTTP 402/i);
  assert.match(text(tree.toJSON()), /24 unique users so far/);
  assert.doesNotMatch(text(tree.toJSON()), /upstream error text/);
  await act(async () => tree.unmount());
});

test('switching AI report providers aborts the previous request and sends the next report to OpenRouter', async () => {
  let config = { provider: 'ollama', baseUrl: 'https://ollama.example.test', model: 'qwen3:4b', apiKey: 'ollama-test-key' };
  const requests = [];
  const priorReport = deferred();
  global.fetch = async (url, options) => {
    requests.push({ url, ...options });
    if (url === 'https://ollama.example.test/api/chat') return priorReport.promise;
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    return Response.json({ choices: [{ message: { role: 'assistant', content: '26 unique users so far.' }, finish_reason: 'stop' }] });
  };
  const load = createLoader({ ...baseMocks,
    '@/storage/ai-report': { loadAiReportConfig: async () => config },
    '@/storage/ai-report-history': createReportHistory(),
    '@/api/rybbit/client': { ...baseMocks['@/api/rybbit/client'], getOverview: async () => ({ users: 26 }) },
    '@/stores/session': dashboardSession({ id: 'private-site', name: 'Private name', domain: 'private.example.test' }),
  });
  const { notifyAiReportConfigChanged } = load('src/storage/ai-report-config-changes.ts');
  const { Dashboard } = load('src/features/overview/overview-screen.tsx');
  let tree;
  await act(async () => { tree = create(React.createElement(Dashboard, { loadOverview: async () => ({ users: 26 }) }), {
    createNodeMock: ({ props }) => props.testID === 'ai-report-model'
      ? { measureInWindow: callback => callback(230, 500, 140, 44) } : null,
  }); });
  await act(async () => { button(tree, 'Generate report').props.onPress(); });
  assert.equal(requests.length, 1);
  await act(async () => {
    config = { provider: 'openrouter', model: 'openrouter/free', apiKey: 'openrouter-test-key' };
    notifyAiReportConfigChanged();
  });
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(requests.length, 1);
  const modelButton = tree.root.findByProps({ testID: 'ai-report-model' });
  assert.equal(modelButton.props.accessibilityLabel, 'openrouter/free');
  await act(async () => modelButton.props.onPress());
  assert.match(text(tree.toJSON()), /OpenRouter and its model provider/);
  assert.equal(requests.length, 1);
  await act(async () => { button(tree, 'Generate report').props.onPress(); });
  assert.equal(requests.length, 2);
  assert.equal(requests[1].headers.Authorization, 'Bearer openrouter-test-key');
  const { model, messages } = JSON.parse(requests[1].body);
  assert.equal(model, 'openrouter/free');
  assert.deepEqual(JSON.parse(messages[1].content).current, { users: 26 });
  assert.doesNotMatch(requests[1].body, /private-site|private\.example\.test|ollama-test-key|openrouter-test-key/);
  await act(async () => priorReport.resolve(Response.json({ done: true, message: { role: 'assistant', content: 'Stale Ollama report' } })));
  assert.match(text(tree.toJSON()), /26 unique users so far/);
  assert.doesNotMatch(text(tree.toJSON()), /Stale Ollama report/);
  await act(async () => tree.unmount());
});

test('connection screen tests before saving, invalidates edits and blocks keyboard bypass', async () => {
  let stored = null; const routes = [];
  const load = createLoader({ ...baseMocks,
    'expo-router': { useLocalSearchParams: () => ({ action: 'add' }), useRouter: () => ({ dismissTo: path => routes.push(path) }) },
    '@/stores/session': { useSession: () => ({
      connections: [savedProfile],
      connectionId: savedProfile.connectionId,
      saveConnection: async (config, replaceId) => { stored = { config, replaceId }; },
    }) },
    '@/storage/connection': {
      ...createLoader()('src/storage/connection-config.ts'),
      loadConnection: async () => assert.fail('adding should not read an existing key'),
    },
  });
  const Screen = load('src/features/onboarding/connection-screen.tsx').default;
  let tree; await act(async () => { tree = create(React.createElement(Screen)); });
  assert.equal(button(tree, 'Save & Continue').props.disabled, true);
  await act(async () => tree.root.findByProps({ accessibilityLabel: 'API Key' }).props.onChangeText('new-key'));
  const pending = deferred(); global.fetch = () => pending.promise;
  await act(async () => { button(tree, 'Test Connection').props.onPress(); });
  assert.equal(button(tree, 'Testing connection').props.disabled, true);
  assert.equal(stored, null);
  await act(async () => { pending.resolve({ ok: true, status: 200, json: async () => [{ id: 'org' }] }); });
  assert.match(text(tree.toJSON()), /Connection verified/);
  assert.equal(button(tree, 'Save & Continue').props.disabled, false);
  assert.equal(stored, null);
  await act(async () => { tree.root.findByProps({ accessibilityLabel: 'API Key' }).props.onChangeText('different'); });
  assert.equal(button(tree, 'Save & Continue').props.disabled, true);
  assert.doesNotMatch(text(tree.toJSON()), /Connection verified/);
  global.fetch = async () => ({ ok: false, status: 401 });
  await act(async () => { await tree.root.findByProps({ accessibilityLabel: 'API Key' }).props.onSubmitEditing(); });
  assert.match(text(tree.toJSON()), /Invalid API key/); assert.equal(stored, null); assert.equal(routes.length, 0);
  global.fetch = async () => ({ ok: true, status: 200, json: async () => [] });
  await act(async () => { await button(tree, 'Test Connection').props.onPress(); });
  await act(async () => { await button(tree, 'Save & Continue').props.onPress(); });
  assert.deepEqual(stored, {
    config: { mode: 'cloud', baseUrl: 'https://app.rybbit.io', apiKey: 'different' },
    replaceId: undefined,
  });
  assert.deepEqual(routes, ['/']);
  await act(async () => tree.unmount());
});

test('editing targets the chosen connection when the form closes mid-save', async () => {
  const pendingWrite = deferred();
  const activeProfile = { ...savedProfile, connectionId: 'active-connection', baseUrl: 'https://active.test' };
  const saves = [], routes = [];
  const load = createLoader({ ...baseMocks,
    'expo-router': {
      useLocalSearchParams: () => ({ connectionId: savedProfile.connectionId }),
      useRouter: () => ({ dismissTo: path => routes.push(path) }),
    },
    '@/stores/session': {
      useSession: () => ({
        connectionId: activeProfile.connectionId,
        connections: [activeProfile, savedProfile],
        async saveConnection(config, replaceId) {
          await pendingWrite.promise;
          saves.push({ config, replaceId });
        },
      }),
    },
    '@/storage/connection': {
      ...createLoader()('src/storage/connection-config.ts'),
      loadConnection: async id => {
        assert.equal(id, savedProfile.connectionId);
        return { ...saved, connectionId: id };
      },
    },
  });
  const Form = load('src/features/onboarding/connection-screen.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Form)); });
  await act(async () => tree.root.findByProps({ accessibilityLabel: 'API Key' }).props.onChangeText('replacement-credential'));
  global.fetch = async () => ({ ok: true, status: 200, json: async () => [] });
  await act(async () => button(tree, 'Test Connection').props.onPress());

  let saving;
  await act(async () => { saving = button(tree, 'Save & Continue').props.onPress(); });
  assert.deepEqual(saves, []);
  await act(async () => tree.unmount());
  await act(async () => { pendingWrite.resolve(); await saving; });

  assert.deepEqual(saves, [{
    config: { ...saved, apiKey: 'replacement-credential' },
    replaceId: savedProfile.connectionId,
  }]);
  assert.deepEqual(routes, []);
});

test('adding starts with a blank key while editing restores saved credentials', async () => {
  for (const adding of [false, true]) {
    const reads = [];
    const load = createLoader({ ...baseMocks,
      'expo-router': { useLocalSearchParams: () => adding ? { action: 'add' } : { connectionId: savedProfile.connectionId }, useRouter: () => ({}) },
      '@/stores/session': { useSession: () => ({ connections: [savedProfile] }) },
      '@/storage/connection': {
        ...createLoader()('src/storage/connection-config.ts'),
        loadConnection: async id => {
          reads.push(id);
          return { ...saved, connectionId: id };
        },
      },
    });
    const Form = load('src/features/onboarding/connection-screen.tsx').default;
    let tree;
    await act(async () => { tree = create(React.createElement(Form)); });
    assert.equal(tree.root.findByProps({ accessibilityLabel: 'API Key' }).props.value, adding ? '' : saved.apiKey);
    assert.equal(button(tree, 'Save & Continue').props.disabled, true);
    assert.deepEqual(reads, adding ? [] : [savedProfile.connectionId]);
    await act(async () => tree.unmount());
  }
});

test('Dashboard renders six cards, retains them while refreshing, and offers retry after failure', async () => {
  const routes = [];
  const load = createLoader({ ...baseMocks,
    'expo-router': { ...baseMocks['expo-router'], Link, useRouter: () => ({ push: path => routes.push(path), navigate: path => routes.push(path), dismissTo: path => routes.push(path) }) },
    '@/stores/session': dashboardSession({ id: '1', name: 'example.test', domain: 'example.test' }),
  });
  const { Dashboard } = load('src/features/overview/overview-screen.tsx');
  const overview = { users: 544, pageviews: 972, sessions: 571, bounce_rate: 85.8, pages_per_session: 1.7, session_duration: 53 };
  let pending = deferred(); let calls = 0;
  const requestedSites = [];
  const requestedRanges = [];
  const loader = queryContext => { calls++; requestedSites.push(queryContext.siteId); requestedRanges.push(queryContext.dateRange); return pending.promise; };
  let tree; await act(async () => { tree = create(React.createElement(Dashboard, { loadOverview: loader })); });
  assert.equal(tree.root.findByProps({ accessibilityLabel: 'Loading today analytics…' }).props.accessibilityRole, 'progressbar');
  await act(async () => { pending.resolve(overview); });
  for (const label of ['Unique Users', 'Sessions', 'Pageviews', 'Pages per Session', 'Bounce Rate', 'Session Duration']) assert.ok(text(tree.toJSON()).includes(label));
  assert.equal((text(tree.toJSON()).match(/example.test/g) ?? []).length, 1);
  assert.equal(tree.root.findAllByType('Globe').length, 1);
  const visitorsCard = tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Open Unique Users chart');
  assert.equal(visitorsCard.props.accessibilityRole, 'button');
  assert.equal(visitorsCard.props.style({ pressed: false })[0].flexBasis, '45%');
  await act(async () => { visitorsCard.props.onPress(); });
  for (const [label, icon] of [['Sessions', 'Repeat2'], ['Pageviews', 'Eye'], ['Pages per Session', 'Layers'], ['Bounce Rate', 'CornerUpLeft'], ['Session Duration', 'Timer']]) {
    const card = tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === `Open ${label} chart`);
    assert.ok(card.findByType(icon));
    await act(async () => { card.props.onPress(); });
  }
  assert.ok(visitorsCard.findByType('Users'));
  assert.equal(tree.root.findAllByType('ChevronRight').length, 0);
  assert.deepEqual(routes, ['/metrics/visitors', '/metrics/sessions', '/metrics/pageviews', '/metrics/pages_per_session', '/metrics/bounce_rate', '/metrics/avg_session_duration']);
  assert.doesNotMatch(text(tree.toJSON()), /Traffic|Referrers/);
  assert.doesNotMatch(text(tree.toJSON()), /Refresh analytics/);
  assert.doesNotMatch(text(tree.toJSON()), /Demo|Sample data/);
  assert.deepEqual(requestedSites, ['1']);
  assert.deepEqual(requestedRanges, [{ preset: 'today' }]);
  pending = deferred();
  await act(async () => { datePicker(tree).props.onValueChange('last-7-days'); });
  assert.equal(calls, 2); assert.deepEqual(requestedRanges.at(-1), { preset: 'last-7-days' });
  await act(async () => { pending.resolve(overview); });
  pending = deferred();
  const refreshControl = () => tree.root.findByType('ScrollView').props.refreshControl;
  await act(async () => { refreshControl().props.onRefresh(); refreshControl().props.onRefresh(); });
  assert.equal(calls, 3); assert.equal(refreshControl().props.refreshing, true);
  assert.deepEqual(requestedRanges.at(-1), { preset: 'last-7-days' });
  assert.match(text(tree.toJSON()), /544/);
  await act(async () => { pending.reject(new Error('Refresh unavailable')); });
  assert.equal(refreshControl().props.refreshing, false); assert.match(text(tree.toJSON()), /Refresh unavailable/); assert.match(text(tree.toJSON()), /544/);
  pending = deferred();
  await act(async () => { button(tree, 'Try again').props.onPress(); });
  await act(async () => { pending.resolve({ users: 0, sessions: 0 }); });
  assert.doesNotMatch(text(tree.toJSON()), /No data yet|Refresh unavailable/);
  pending = deferred();
  await act(async () => { refreshControl().props.onRefresh(); });
  await act(async () => { pending.resolve(null); });
  assert.match(text(tree.toJSON()), /No data yet/);
  await act(async () => tree.unmount());
});

test('Dashboard displays valid previous-period changes and hides them when comparison fails', async () => {
  const load = createLoader({ ...baseMocks,
    '@/stores/session': dashboardSession({ id: '1', name: 'example.test', domain: 'example.test' }),
  });
  const { Dashboard } = load('src/features/overview/overview-screen.tsx');
  const current = { users: 150, sessions: 80, pageviews: 200, pages_per_session: 2, bounce_rate: 40, session_duration: 120 };
  const previous = { users: 100, sessions: 100, pageviews: 0, pages_per_session: 1, bounce_rate: 50, session_duration: 180 };
  const contexts = []; let comparisonCalls = 0;
  const loadPreviousOverview = async context => {
    contexts.push(context);
    return ++comparisonCalls === 1 ? previous : Promise.reject(new Error('Comparison unavailable'));
  };
  let tree; await act(async () => { tree = create(React.createElement(Dashboard, {
    loadOverview: async () => current, loadPreviousOverview, loadTraffic: async () => [],
  })); });
  assert.equal(comparisonCalls, 1);
  assert.equal(contexts[0].siteId, '1');
  assert.deepEqual(contexts[0].dateRange, { preset: 'today' });
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Up 50.0 percent from previous period' }));
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Down 20.0 percent from previous period' }).length, 2);
  assert.equal(tree.root.findAllByType('ArrowUp').length, 2);
  assert.equal(tree.root.findAllByType('ArrowDown').length, 3);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Up 0.0 percent from previous period' }).length, 0);
  await act(async () => { refreshControl(tree).props.onRefresh(); });
  assert.equal(comparisonCalls, 2);
  assert.match(text(tree.toJSON()), /Unique Users150/);
  assert.equal(tree.root.findAllByType('ArrowUp').length, 0);
  assert.equal(tree.root.findAllByType('ArrowDown').length, 0);
  await act(async () => tree.unmount());
});

test('traffic chart redraws to its available width and shows intermediate time labels', async () => {
  const load = createLoader(baseMocks);
  const { TrendChart, visitorsSeries } = load('src/features/overview/traffic-chart.tsx');
  const points = Array.from({ length: 12 }, (_, hour) => ({ time: `2026-01-01 ${String(hour).padStart(2, '0')}:00:00`, users: hour + 4, pageviews: hour + 7 }));
  let tree;
  await act(async () => { tree = create(React.createElement(TrendChart, { points, bucket: 'hour', series: visitorsSeries, height: 140, accessibilityLabel: 'Visitors trend' })); });
  await act(async () => { tree.root.findAllByType('View').find(node => node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 640 } } }); });
  assert.equal(tree.root.findByType('Svg').props.viewBox, '0 0 640 140');
  assert.match(tree.root.findAllByType('Path').find(node => node.props.stroke).props.d, /L 640\.00 /);
  assert.match(text(tree.toJSON()), /00:00.*03:00.*06:00.*08:00.*11:00/);
  await act(async () => tree.unmount());
});

test('metric route passes the chart anchor and leaves app orientation unchanged', async () => {
  const load = createLoader({
    'expo-router': { Redirect: 'Redirect', useLocalSearchParams: () => ({ metric: 'visitors' }) },
    '@/features/metrics/metric-detail-screen': 'MetricDetailScreen',
  });
  const Route = load('src/app/metrics/[metric].tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Route)); });
  assert.equal(tree.root.findByType('MetricDetailScreen').props.anchor, 'visitors');
  assert.equal(require('../app.json').expo.orientation, 'portrait');
  await act(async () => tree.unmount());
});

test('native navigation permits device rotation only on the metric detail route', async () => {
  const Stack = Object.assign(({ children, ...props }) => React.createElement('Stack', props, children), { Screen: 'StackScreen' });
  const load = createLoader({ ...baseMocks,
    'react-native': { ...native, Platform: { Version: 27 } },
    'expo-router/stack': { Stack },
    'expo-splash-screen': { preventAutoHideAsync: async () => {}, hide: () => {} },
    'react-native-gesture-handler': { GestureHandlerRootView: 'GestureHandlerRootView' },
    'expo-router/react-navigation': { DarkTheme: { colors }, DefaultTheme: { colors }, ThemeProvider: 'ThemeProvider' },
    '@/stores/appearance': { AppearanceProvider: 'AppearanceProvider' },
    '@/stores/session': { SessionProvider: 'SessionProvider', useSession: () => ({ ready: true }) },
    '@/stores/theme': { useTheme: () => ({ ready: true, scheme: 'light', colors }) },
  });
  const Layout = load('src/app/_layout.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Layout)); });
  assert.equal(tree.root.findByType('Stack').props.screenOptions.orientation, 'portrait');
  assert.equal(tree.root.findByType('Stack').props.screenOptions.headerBackButtonDisplayMode, 'minimal');
  const screens = tree.root.findAllByType('StackScreen');
  assert.deepEqual(screens.filter(node => node.props.options?.orientation === 'all').map(node => node.props.name), ['metrics/[metric]']);
  for (const screen of screens.filter(node => node.props.name !== 'metrics/[metric]')) {
    assert.equal(screen.props.options?.orientation ?? 'portrait', 'portrait');
  }
  assert.deepEqual(require('../app.json').expo.ios.infoPlist.UISupportedInterfaceOrientations,
    ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight']);
  await act(async () => tree.unmount());
  const tabLoad = createLoader({ ...baseMocks,
    'react-native': { ...native, Platform: { Version: 26 } },
    'expo-router/stack': { Stack },
  });
  const { TabStack } = tabLoad('src/components/tab-stack.ios.tsx');
  await act(async () => { tree = create(React.createElement(TabStack, { title: 'Dashboard' })); });
  assert.equal(tree.root.findByType('Stack').props.screenOptions.orientation, 'portrait',
    'nested native tab stacks must also set portrait; UIKit reads the innermost controller');
  assert.equal(tree.root.findByType('Stack').props.screenOptions.headerBackButtonDisplayMode, 'minimal');
  await act(async () => tree.unmount());
});

test('metric details follow rotation and unfolding, preserve data, and retain failure navigation', async () => {
  let dimensions = { width: 390, height: 844 };
  let options = {}; let focused = true; let requests = 0; let backs = 0;
  const navigation = { setOptions: next => { options = { ...options, ...next }; } };
  const pending = deferred();
  const loader = async () => { requests++; return pending.promise; };
  const load = createLoader({ ...baseMocks,
    'react-native': { ...native, useWindowDimensions: () => dimensions },
    'expo-router': { ...baseMocks['expo-router'], useNavigation: () => navigation,
      useRouter: () => ({ back: () => backs++ }),
      useFocusEffect: callback => React.useEffect(() => focused ? callback() : undefined, [callback, focused]),
    },
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }),
  });
  const Detail = load('src/features/metrics/metric-detail-screen.tsx').default;
  let tree;
  const render = () => React.createElement(Detail, { anchor: 'visitors', loadDetail: loader });
  await act(async () => { tree = create(render()); });
  assert.equal(options.headerShown, true);
  dimensions = { width: 844, height: 390 };
  await act(async () => tree.update(render()));
  assert.equal(options.headerShown, true, 'loading must keep the native back button');
  await act(async () => pending.resolve({ overview: { users: 5 }, points: [{ time: '2026-01-01 00:00:00', users: 5 }] }));
  assert.equal(options.headerShown, false);
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Close expanded chart' }));
  await act(async () => tree.root.findByProps({ accessibilityLabel: 'Close expanded chart' }).props.onPress());
  assert.equal(backs, 1);
  dimensions = { width: 390, height: 844 };
  await act(async () => tree.update(render()));
  assert.equal(options.headerShown, true);
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Expand Unique Users chart' }));
  assert.equal(requests, 1, 'rotation must not repeat the analytics request');
  await act(async () => tree.root.findByProps({ accessibilityLabel: 'Expand Unique Users chart' }).props.onPress());
  assert.equal(tree.root.findAllByType('Modal').length, 1);
  dimensions = { width: 466, height: 678 };
  await act(async () => tree.update(render()));
  assert.equal(tree.root.findAllByType('Modal').length, 1, 'the cover display keeps the expanded chart open');
  dimensions = { width: 951, height: 669 };
  await act(async () => tree.update(render()));
  assert.equal(options.headerShown, true, 'the unfolded display leaves the list header visible');
  assert.equal(tree.root.findAllByType('Modal').length, 1, 'unfolding keeps a manually expanded chart open');
  await act(async () => tree.root.findByType('Modal').findByProps({ accessibilityLabel: 'Close expanded chart' }).props.onPress());
  assert.equal(backs, 1, 'closing the modal on the unfolded display stays on the list');
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Expand Unique Users chart' }));
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Close expanded chart' }).length, 0);
  assert.equal(requests, 1, 'unfolding must not repeat the analytics request');
  await act(async () => tree.root.findByProps({ accessibilityLabel: 'Expand Unique Users chart' }).props.onPress());
  dimensions = { width: 844, height: 390 };
  await act(async () => tree.update(render()));
  assert.equal(options.headerShown, false);
  await act(async () => tree.root.findByType('Modal').findByProps({ accessibilityLabel: 'Close expanded chart' }).props.onPress());
  assert.equal(backs, 2, 'one close leaves the landscape page even when opened from the fullscreen button');
  assert.equal(tree.root.findAllByType('Modal').length, 0);
  focused = false;
  await act(async () => tree.update(render()));
  assert.equal(options.headerShown, true, 'blur restores native navigation even if the route remains mounted');
  await act(async () => tree.unmount());

  const failureLoad = createLoader({ ...baseMocks,
    'react-native': { ...native, useWindowDimensions: () => dimensions },
    'expo-router': { ...baseMocks['expo-router'], useNavigation: () => navigation },
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }),
  });
  const FailedDetail = failureLoad('src/features/metrics/metric-detail-screen.tsx').default;
  await act(async () => { tree = create(React.createElement(FailedDetail, { anchor: 'visitors', loadDetail: async () => { throw new Error('Offline'); } })); });
  assert.equal(options.headerShown, true);
  assert.match(text(tree.toJSON()), /Offline/);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Close expanded chart' }).length, 0);
  await act(async () => tree.unmount());
});

test('Visitors fills the current series and draws a neutral solid comparison on the same scale', async () => {
  const { TrendChart, visitorsSeries } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const points = [{ time: '2026-01-02 00:00:00', users: 5, pageviews: 8 }, { time: '2026-01-02 01:00:00', users: 10, pageviews: 12 }];
  let tree; await act(async () => { tree = create(React.createElement(TrendChart, { points, bucket: 'hour', series: visitorsSeries, comparisonValues: [20, 4], comparisonLabel: 'Yesterday', accessibilityLabel: 'Visitors trend' })); });
  const paths = tree.root.findAllByType('Path');
  assert.equal(paths.length, 3);
  assert.match(paths[0].props.fill, /^url\(#/);
  assert.match(paths[0].props.d, / Z$/);
  assert.equal(paths[1].props.stroke, colors.chartComparison);
  assert.equal(paths[1].props.strokeDasharray, undefined);
  assert.equal(paths[2].props.stroke, colors.accent);
  assert.match(paths[1].props.d, /^M 0\.00 8\.00/);
  assert.match(text(tree.toJSON()), /Yesterday/);
  assert.doesNotMatch(paths[1].props.d, /NaN/);
  await act(async () => tree.unmount());
});

test('Visitors keeps future buckets on the axis but only draws an unfilled dashed transition', async () => {
  const { TrendChart, visitorsSeries } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const points = [
    { time: '2000-01-01 00:00:00', users: 5, pageviews: 8 },
    { time: '2000-01-01 01:00:00', users: 10, pageviews: 12 },
    { time: '2099-01-01 02:00:00', users: 0, pageviews: 0 },
    { time: '2099-01-01 03:00:00', users: 0, pageviews: 0 },
  ];
  let tree; await act(async () => { tree = create(React.createElement(TrendChart, {
    points, bucket: 'hour', timeZone: 'Asia/Hong_Kong', series: visitorsSeries, accessibilityLabel: 'Visitors trend',
  })); });
  const paths = tree.root.findAllByType('Path');
  const solid = paths.find(node => node.props.stroke && !node.props.strokeDasharray);
  const future = paths.find(node => node.props.strokeDasharray);
  assert.match(solid.props.d, /L 106\.67 /);
  assert.doesNotMatch(solid.props.d, /213\.33/);
  assert.match(future.props.d, /^M 106\.67 .* L 213\.33 /);
  assert.doesNotMatch(future.props.d, /320\.00/);
  assert.equal(future.props.fill, 'none');
  assert.doesNotMatch(paths[0].props.d, /213\.33/);
  assert.match(text(tree.toJSON()), /03:00/);
  await act(async () => tree.unmount());
});

test('Visitors time boundary uses analytics timezone and bucket precision, including zoned ISO timestamps', () => {
  const { chartElapsedCount } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const point = time => ({ time, users: 0, pageviews: 0 });
  const now = new Date('2026-10-18T16:30:00Z');
  const hours = ['2026-10-18 23:00:00', '2026-10-19 00:00:00', '2026-10-19 01:00:00'].map(point);
  assert.equal(chartElapsedCount(hours, 'hour', 'Asia/Hong_Kong', now), 1);
  assert.equal(chartElapsedCount(hours, 'hour', 'UTC', now), 0);
  assert.equal(chartElapsedCount(['2026-10-18T16:00:00Z', '2026-10-18T17:00:00Z'].map(point), 'hour', 'Asia/Hong_Kong', now), 0);
  assert.equal(chartElapsedCount(['2026-10-18 16:29:00', '2026-10-18 16:30:00', '2026-10-18 16:31:00'].map(point), 'minute', 'UTC', now), 1);
  assert.equal(chartElapsedCount(['2026-10-18', '2026-10-19', '2026-10-20'].map(point), 'day', 'Asia/Hong_Kong', now), 1);
  assert.equal(chartElapsedCount(['2026-10-01', '2026-11-01'].map(point), 'month', 'UTC', now), 0);
  assert.equal(chartElapsedCount(['2026-10-17 23:00:00'].map(point), 'hour', 'UTC', now), 1);
  assert.equal(chartElapsedCount([], 'hour', 'UTC', now), 0);
});

test('Today at 21:30 +08 draws the 21–22 bucket dashed on a fixed 0–24 axis', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-10-18T13:30:00Z') });
  const { TrendChart, visitorsSeries } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const points = Array.from({ length: 22 }, (_, hour) => ({ time: `2026-10-18 ${String(hour).padStart(2, '0')}:00:00`, users: hour + 1, pageviews: 2 }));
  let tree; await act(async () => { tree = create(React.createElement(TrendChart, {
    points, bucket: 'hour', fullDay: true, timeZone: 'Asia/Hong_Kong', series: visitorsSeries, accessibilityLabel: 'Visitors trend',
  })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const paths = tree.root.findAllByType('Path');
  const dashed = paths.find(node => node.props.strokeDasharray);
  const solid = paths.find(node => node.props.stroke && !node.props.strokeDasharray);
  assert.match(dashed.props.d, /^M 280\.00 .* L 293\.33 /);
  assert.match(solid.props.d, / L 280\.00 [\d.]+$/);
  assert.doesNotMatch(paths[0].props.d, /293\.33/);
  assert.match(text(tree.toJSON()), /00:00.*06:00.*12:00.*18:00.*24:00/);
});

test('Today at 01:00 keeps the full axis and full Yesterday comparison even with only two current buckets', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-10-17T17:00:00Z') });
  const { TrendChart, visitorsSeries } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const points = [0, 1].map(hour => ({ time: `2026-10-18 0${hour}:00:00`, users: hour + 2, pageviews: 2 }));
  const comparisonPoints = Array.from({ length: 24 }, (_, hour) => ({ time: `2026-10-17 ${String(hour).padStart(2, '0')}:00:00`, users: 10, pageviews: 20 }));
  let tree; await act(async () => { tree = create(React.createElement(TrendChart, {
    points, comparisonPoints, comparisonLabel: 'Yesterday', bucket: 'hour', fullDay: true, timeZone: 'Asia/Hong_Kong', series: visitorsSeries, accessibilityLabel: 'Visitors trend',
  })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const paths = tree.root.findAllByType('Path');
  assert.match(paths.find(node => node.props.strokeDasharray).props.d, /^M 13\.33 .* L 26\.67 /);
  assert.match(paths.find(node => node.props.stroke === colors.chartComparison).props.d, / L 320\.00 [\d.]+$/);
  assert.match(text(tree.toJSON()), /00:00.*24:00.*Yesterday/);
  await act(async () => { tree.root.findAllByType('View').find(node => node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 640 } } }); });
  assert.match(text(tree.toJSON()), /00:00.*03:00.*06:00.*09:00.*12:00.*15:00.*18:00.*21:00.*24:00/);
});

test('Today bucket endpoints handle midnight, 23–24, missing buckets and ISO timezone conversion', () => {
  const { dailyChartData } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const points = [{ time: '2026-10-17T16:00:00Z', users: 7, pageviews: 12 }, { time: '2026-10-18 23:00:00', users: 3, pageviews: 5 }];
  const midnight = dailyChartData(points, undefined, 'Asia/Hong_Kong', new Date('2026-10-17T16:00:00Z'));
  assert.equal(midnight.values.users.length, 25);
  assert.deepEqual(midnight.values.users.slice(0, 3), [0, 7, 0]);
  assert.equal(midnight.elapsedCount, 1);
  assert.equal(midnight.comparisonValues.every(value => value === null), true);
  const lastHour = dailyChartData(points, undefined, 'Asia/Hong_Kong', new Date('2026-10-18T15:59:00Z'));
  assert.equal(lastHour.elapsedCount, 24);
  assert.equal(lastHour.values.users[24], 3);
});

test('Visitors shows the full Today axis with zero current buckets in both portrait and expanded views', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-10-18T01:00:00Z') });
  const load = createLoader({ ...baseMocks,
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }),
  });
  const Detail = load('src/features/metrics/metric-detail-screen.tsx').default;
  let tree; await act(async () => { tree = create(React.createElement(Detail, {
    anchor: 'visitors', loadDetail: async () => ({ overview: { users: 0 }, points: [], yesterday: null, comparisonError: null }),
  })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  assert.equal(tree.root.findAllByType('Svg').length, 1);
  assert.match(text(tree.toJSON()), /00:00.*24:00/);
  await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Expand Unique Users chart' }).props.onPress(); });
  assert.equal(tree.root.findAllByType('Svg').length, 2);
  assert.equal(tree.root.findAllByType('Text').filter(node => node.props.children === '24:00').length, 2);
});

test('fullscreen chart animates natively, follows safe edges and keeps a large close control outside scrolling content', async () => {
  let closes = 0;
  let insets = { top: 62, right: 0, bottom: 34, left: 0 };
  const load = createLoader({ ...baseMocks,
    'react-native-safe-area-context': { ...baseMocks['react-native-safe-area-context'],
      useSafeAreaInsets: () => insets,
    },
    '@/features/overview/traffic-chart': { TrendChart: 'TrendChart' },
  });
  const { ExpandedMetricChart } = load('src/features/metrics/expanded-metric-chart.tsx');
  let tree;
  const props = {
    title: 'Visitors', chart: { points: [] }, onClose: () => closes++,
  };
  await act(async () => { tree = create(React.createElement(ExpandedMetricChart, props)); });
  const modal = tree.root.findByType('Modal');
  assert.equal(modal.findAllByType('SafeAreaProvider').length, 1);
  assert.equal(modal.props.animationType, 'fade');
  assert.deepEqual(modal.props.supportedOrientations, ['portrait', 'landscape-left', 'landscape-right']);
  const panel = () => modal.findAllByType('View').find(node => Array.isArray(node.props.style));
  assert.deepEqual(panel().props.style[1], { paddingTop: 70, paddingRight: 16, paddingBottom: 42, paddingLeft: 16 });
  const close = tree.root.findByProps({ accessibilityLabel: 'Close expanded chart' });
  const closeStyle = Object.assign({}, ...close.props.style({ pressed: false }).filter(Boolean));
  assert.ok(closeStyle.width >= 44 && closeStyle.height >= 44);
  assert.equal(tree.root.findByType('ScrollView').findAllByProps({ accessibilityLabel: 'Close expanded chart' }).length, 0);
  // Native rotation reports the notch on either side; no manual rotation or
  // absolute window-sized frame should override the modal's actual bounds.
  for (const side of ['left', 'right']) {
    insets = { top: 0, right: 0, bottom: 21, left: 0, [side]: 62 };
    await act(async () => tree.update(React.createElement(ExpandedMetricChart, { ...props })));
    assert.equal(panel().props.style[1][`padding${side === 'left' ? 'Left' : 'Right'}`], 78);
    assert.equal(panel().props.style[0].flex, 1);
    assert.equal(panel().props.style[0].transform, undefined);
  }
  await act(async () => { close.props.onPress(); modal.props.onRequestClose(); });
  assert.equal(closes, 2);
  await act(async () => tree.unmount());
});

test('expanded plot reserves measured labels, legend and inspection height as selection and text size change', async () => {
  const { TrendChart, visitorsSeries } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const points = [{ time: '2026-01-01 00:00:00', users: 2 }, { time: '2026-01-01 01:00:00', users: 4 }];
  let tree;
  await act(async () => { tree = create(React.createElement(TrendChart, {
    points, bucket: 'hour', series: visitorsSeries, availableHeight: 280,
    interactive: true, comparisonValues: [3, 5], comparisonLabel: 'Yesterday', accessibilityLabel: 'Expanded trend',
  })); });
  const details = tree.root.findAllByType('View').find(node => node.props.onLayout && node.findAllByType('Svg').length === 0);
  assert.match(text(details), /00:00.*TodayYesterday.*Tap the chart/);
  await act(async () => details.props.onLayout({ nativeEvent: { layout: { height: 100 } } }));
  assert.equal(tree.root.findByType('Svg').props.height, 172);
  await act(async () => tree.root.findByType('Pressable').props.onPress({ nativeEvent: { locationX: 0 } }));
  assert.match(text(details), /Yesterday: 3/);
  await act(async () => details.props.onLayout({ nativeEvent: { layout: { height: 140 } } }));
  assert.equal(tree.root.findByType('Svg').props.height, 132);
  // Extreme text sizes retain an inspectable plot; the modal scrolls its body.
  await act(async () => details.props.onLayout({ nativeEvent: { layout: { height: 260 } } }));
  assert.equal(tree.root.findByType('Svg').props.height, 80);
  await act(async () => tree.unmount());
});

test('Dashboard cancels an active refresh when leaving the screen', async () => {
  const load = createLoader({ ...baseMocks, '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }) });
  const { Dashboard } = load('src/features/overview/overview-screen.tsx');
  let signal; let calls = 0;
  const loader = (queryContext, next) => { assert.equal(queryContext.siteId, 'site-1'); assert.deepEqual(queryContext.dateRange, { preset: 'today' }); assert.ok(queryContext.timeZone); signal = next; return ++calls === 1 ? Promise.resolve({ users: 1 }) : new Promise(() => {}); };
  let tree; await act(async () => { tree = create(React.createElement(Dashboard, { loadOverview: loader, loadTraffic: async () => [] })); });
  await act(async () => { refreshControl(tree).props.onRefresh(); });
  await act(async () => tree.unmount()); assert.equal(signal.aborted, true);
});

test('an Explore traffic failure keeps Referrers usable and can be retried independently', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-01-01T01:30:00Z') });
  const load = createLoader({ ...baseMocks, '@/stores/session': dashboardSession({ id: '1', name: 'Site', domain: 'site.test' }) });
  const { Explore } = load('src/features/explore/explore-screen.tsx');
  let fail = true;
  const points = [{ time: '2026-01-01 00:00:00', users: 2, pageviews: 3 }];
  const loadTraffic = async () => { if (fail) throw new Error('Chart unavailable'); return points; };
  let tree; await act(async () => { tree = create(React.createElement(Explore, { loadOverview: async () => ({ users: 10, pageviews: 20, sessions: 8 }), loadTraffic })); });
  assert.match(text(tree.toJSON()), /Visitors10/);
  assert.match(text(tree.toJSON()), /Unable to load trafficChart unavailable/);
  fail = false;
  await act(async () => { await button(tree, 'Try chart again').props.onPress(); });
  assert.doesNotMatch(text(tree.toJSON()), /Chart unavailable/);
  assert.ok(tree.root.findAllByProps({ accessibilityLabel: 'Traffic trend with 1 time buckets' }).some(node => node.props.accessibilityRole === 'image'));
  const paths = tree.root.findAllByType('Path');
  const solid = paths.filter(node => node.props.stroke && !node.props.strokeDasharray);
  assert.equal(solid.length, 2); assert.notEqual(solid[0].props.stroke, solid[1].props.stroke);
  assert.match(text(tree.toJSON()), /00:00.*24:00/);
  for (const path of paths) assert.doesNotMatch(path.props.d, /NaN/);
  await act(async () => tree.unmount());
});

test('Visitors detail inherits the shared site and range, refreshes, and updates the shared range', async () => {
  const load = createLoader({ ...baseMocks, 'expo-router': { ...baseMocks['expo-router'], Link, Redirect: 'Redirect' },
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }) });
  const Detail = load('src/features/metrics/metric-detail-screen.tsx').default;
  let pending = deferred(); const requests = [];
  const loader = queryContext => { requests.push(queryContext); return pending.promise; };
  const points = [{ time: '2026-01-01 00:00:00', users: 5, pageviews: 8 }, { time: '2026-01-02 00:00:00', users: 7, pageviews: 10 }];
  let tree; await act(async () => { tree = create(React.createElement(Detail, { anchor: 'visitors', loadDetail: loader })); });
  assert.equal(tree.root.findByProps({ accessibilityLabel: 'Loading metric trends…' }).props.accessibilityRole, 'progressbar');
  await act(async () => { pending.resolve({ overview: { users: 513 }, points }); });
  assert.match(text(tree.toJSON()), /Unique Users513/);
  assert.ok(tree.root.findAllByProps({ accessibilityLabel: 'Unique Users trend with 2 time buckets' }).some(node => node.props.accessibilityRole === 'adjustable'));
  await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Expand Unique Users chart' }).props.onPress(); });
  assert.ok(tree.root.findByType('Modal'));
  assert.equal(tree.root.findByType('Modal').props.animationType, 'fade');
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Expanded Unique Users trend with 2 time buckets' }));
  await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Close expanded chart' }).props.onPress(); });
  assert.equal(tree.root.findAllByType('Modal').length, 0);
  assert.deepEqual(requests[0].dateRange, { preset: 'today' }); assert.equal(requests[0].siteId, 'site-1');
  pending = deferred();
  await act(async () => { datePicker(tree).props.onValueChange('last-7-days'); });
  assert.deepEqual(requests.at(-1).dateRange, { preset: 'last-7-days' });
  await act(async () => { pending.resolve({ overview: { users: 900 }, points }); });
  pending = deferred();
  const refreshControl = tree.root.findByType('ScrollView').props.refreshControl;
  await act(async () => { refreshControl.props.onRefresh(); });
  assert.deepEqual(requests.at(-1).dateRange, { preset: 'last-7-days' });
  await act(async () => { pending.resolve({ overview: { users: 901 }, points }); });
  assert.match(text(tree.toJSON()), /Unique Users901/);
  await act(async () => tree.unmount());
});

test('Visitors detail handles empty and error results', async () => {
  const make = (loader) => {
    const load = createLoader({ ...baseMocks, 'expo-router': { ...baseMocks['expo-router'], Link, Redirect: 'Redirect' },
      '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }) });
    const Detail = load('src/features/metrics/metric-detail-screen.tsx').default;
    return React.createElement(Detail, { anchor: 'visitors', loadDetail: loader });
  };
  let empty; await act(async () => { empty = create(make(async () => ({ overview: {}, points: [] }))); });
  assert.match(text(empty.toJSON()), /Unique UsersNo data was recorded for this range/);
  await act(async () => empty.unmount());
  let failed; await act(async () => { failed = create(make(async () => { throw new Error('Visitors unavailable'); })); });
  assert.match(text(failed.toJSON()), /Unable to load dataVisitors unavailable/);
  await act(async () => failed.unmount());
});

test('Traffic detail shows both real series and follows the shared date range', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-01-01T01:30:00Z') });
  const load = createLoader({ ...baseMocks, 'expo-router': { Link, Redirect: 'Redirect' },
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }) });
  const Detail = load('src/features/overview/traffic-detail-screen.tsx').default;
  const pending = []; const requests = [];
  const loader = (context, signal) => { const next = deferred(); pending.push(next); requests.push({ context, signal }); return next.promise; };
  const points = [
    { time: '2026-01-01 00:00:00', users: 4, pageviews: 9 },
    { time: '2026-01-01 01:00:00', users: 6, pageviews: 12 },
  ];
  let tree; await act(async () => { tree = create(React.createElement(Detail, { loadTraffic: loader })); });
  assert.equal(tree.root.findByProps({ accessibilityLabel: 'Loading traffic…' }).props.accessibilityRole, 'progressbar');
  assert.equal(requests[0].context.siteId, 'site-1');
  await act(async () => { pending[0].resolve(points); });
  assert.equal(tree.root.findAllByType('Path').filter(node => node.props.stroke && !node.props.strokeDasharray).length, 2);
  assert.equal(tree.root.findAllByType('Path').filter(node => node.props.strokeDasharray).length, 2);
  assert.match(text(tree.toJSON()), /00:00.*24:00/);
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Traffic trend with 2 time buckets' }));
  await act(async () => { datePicker(tree).props.onValueChange('last-7-days'); });
  assert.deepEqual(requests[1].context.dateRange, { preset: 'last-7-days' });
  await act(async () => { pending[1].resolve([]); });
  assert.match(text(tree.toJSON()), /No traffic was recorded for this range/);
  await act(async () => { refreshControl(tree).props.onRefresh(); });
  assert.deepEqual(requests[2].context.dateRange, { preset: 'last-7-days' });
  await act(async () => { pending[2].reject(new Error('Traffic unavailable')); });
  assert.match(text(tree.toJSON()), /Traffic unavailable/);
  await act(async () => { button(tree, 'Try again').props.onPress(); });
  await act(async () => { pending[3].resolve(points); });
  assert.equal(tree.root.findAllByType('Path').filter(node => node.props.stroke).length, 2);
  await act(async () => tree.unmount());
  assert.equal(requests[1].signal.aborted, true);
});

test('Explore and Traffic details show complete calendar axes even when the server stops at the current bucket', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-10-28T05:58:00Z') });
  for (const [preset, first, last, time] of [
    ['today', '00:00', '24:00', '2026-10-28 13:00:00'],
    ['this-week', '10-26', '11-01', '2026-10-28 00:00:00'],
    ['this-month', '10-01', '10-31', '2026-10-28 00:00:00'],
  ]) {
    const dateRange = { preset };
    const timeZone = 'Asia/Hong_Kong';
    const site = { id: 'site-1', name: 'Site', domain: 'site.test' };
    const analyticsContext = { serverUrl: 'https://example.test', siteId: site.id, dateRange, timeZone, filters: [] };
    const load = createLoader({ ...baseMocks,
      'expo-router': { ...baseMocks['expo-router'], Redirect: 'Redirect' },
      '@/stores/session': { useSession: () => ({ site, dateRange, timeZone, analyticsContext, selectDateRange: () => {} }) },
    });
    const { Explore } = load('src/features/explore/explore-screen.tsx');
    const Detail = load('src/features/overview/traffic-detail-screen.tsx').default;
    const loadTraffic = async () => [{ time, users: 7, pageviews: 11 }];
    for (const [Component, props] of [[Explore, { loadOverview: async () => ({ users: 7, pageviews: 11 }), loadTraffic }], [Detail, { loadTraffic }]]) {
      let tree;
      await act(async () => { tree = create(React.createElement(Component, props)); });
      const chart = tree.root.findByType(load('src/features/overview/traffic-chart.tsx').TrendChart);
      const labels = chart.findAllByType('Text').map(node => text(node)).filter(label => /^\d{2}[:\-]\d{2}$/.test(label));
      assert.equal(labels[0], first, `${Component.name} ${preset} starts at the period boundary`);
      assert.equal(labels.at(-1), last, `${Component.name} ${preset} ends at the period boundary`);
      assert.equal(chart.findAllByType('Path').filter(node => node.props.strokeDasharray).length, 2);
      await act(async () => tree.unmount());
    }
  }
});

test('Explore previews only five referrers and opens the full list', async () => {
  const routes = []; const queries = [];
  const load = createLoader({ ...baseMocks,
    'expo-router': { ...baseMocks['expo-router'], Link, useRouter: () => ({ push: path => routes.push(path), navigate: path => routes.push(path), dismissTo: path => routes.push(path) }) },
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }),
  });
  const { Explore } = load('src/features/explore/explore-screen.tsx');
  const items = Array.from({ length: 6 }, (_, index) => ({ value: `source-${index}.example`, count: 6 - index, percentage: 30 - index * 4 }));
  const loadReferrers = async (query, signal) => { queries.push({ query, signal }); return { items, totalCount: 20, page: 1, limit: 5, nextPage: 2 }; };
  let tree; await act(async () => { tree = create(React.createElement(Explore, {
    loadOverview: async () => ({ users: 10, pageviews: 20, sessions: 8 }), loadTraffic: async () => [], loadReferrers,
  })); });
  assert.deepEqual(queries[0].query, {
    context: { serverUrl: 'https://example.test', siteId: 'site-1', dateRange: { preset: 'today' }, timeZone: 'UTC', filters: [] },
    dimension: 'referrer', limit: 5,
  });
  assert.equal(tree.root.findAllByType('Link2').length, 1);
  assert.equal(tree.root.findAllByType('Globe').length, 6);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'source-5.example, 1 sessions' }).length, 0);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'source-4.example, 2 sessions' }).length, 1);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'View all referrers' }).length, 0);
  assert.doesNotMatch(text(tree.toJSON()), /View all/);
  await act(async () => { tree.root.findByProps({ accessibilityLabel: 'See all referrers' }).props.onPress(); });
  assert.deepEqual(routes, ['/referrers']);
  await act(async () => { refreshControl(tree).props.onRefresh(); });
  assert.equal(queries.length, 2); assert.equal(queries[1].query.limit, 5);
  await act(async () => { datePicker(tree).props.onValueChange('last-7-days'); });
  assert.deepEqual(queries.at(-1).query.context.dateRange, { preset: 'last-7-days' });
  await act(async () => tree.unmount());
});

test('Explore switches source tabs, cancels stale data and opens the selected UTM breakdown', async t => {
  const Session = React.createContext(null);
  const routes = [];
  const requests = [];
  const stale = deferred();
  const site = { id: 'site-1', name: 'Site', domain: 'site.test' };
  const range = { preset: 'today' };
  const load = createLoader({ ...baseMocks,
    'expo-router': { ...baseMocks['expo-router'], useRouter: () => ({ push: route => routes.push(route) }) },
    '@/stores/session': { useSession: () => React.use(Session) },
  });
  const { Explore } = load('src/features/explore/explore-screen.tsx');
  const loadReferrers = async (query, signal) => {
    requests.push({ query, signal });
    if (query.dimension === 'referrer') return stale.promise;
    const value = query.dimension === 'channel' ? 'Organic Search' : query.dimension === 'utm_source' ? 'newsletter' : '00125';
    return { items: [{ value, count: 7, percentage: 100 }], totalCount: 1, nextPage: null };
  };
  function App() {
    const [filters, selectFilters] = React.useState([]);
    const analyticsContext = React.useMemo(() => ({ serverUrl: 'https://example.test', siteId: site.id, dateRange: range, timeZone: 'UTC', filters }), [filters]);
    return React.createElement(Session, { value: { site, dateRange: range, analyticsContext, filters, selectFilters, timeZone: 'UTC' } },
      React.createElement(Explore, { loadOverview: async () => ({ users: 10 }), loadTraffic: async () => [], loadReferrers }));
  }
  let tree;
  await act(async () => { tree = create(React.createElement(App)); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const press = async label => { await act(async () => tree.root.findByProps({ accessibilityLabel: label }).props.onPress()); };
  assert.deepEqual(requests.map(({ query }) => query.dimension), ['referrer']);
  await press('Channels');
  assert.equal(requests[0].signal.aborted, true);
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Organic Search, 7 sessions' }));
  await act(async () => stale.resolve({ items: [{ value: 'stale.example', count: 2, percentage: 100 }], totalCount: 1, nextPage: null }));
  assert.doesNotMatch(text(tree.toJSON()), /stale\.example/);

  await press('UTM');
  assert.equal(requests.at(-1).query.dimension, 'utm_source');
  const picker = () => tree.root.findAllByType('Picker').find(node => node.props.selectedValue?.startsWith('utm_'));
  assert.deepEqual(React.Children.toArray(picker().props.children).map(item => item.props.value), [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  ]);
  await act(async () => picker().props.onValueChange('utm_campaign'));
  await press('See all UTM campaign');
  assert.deepEqual(routes, [{ pathname: '/referrers', params: { dimension: 'utm_campaign' } }]);
  await press('Channels');
  await press('UTM');
  assert.equal(picker().props.selectedValue, 'utm_campaign');
  await press('00125, 7 sessions');
  assert.equal(picker().props.selectedValue, 'utm_campaign');
  assert.deepEqual(requests.at(-1).query.context.filters, [{ parameter: 'utm_campaign', type: 'equals', value: ['00125'] }]);
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Remove filter UTM campaign: 00125' }));
});

test('Explore pins each section header and updates sticky indices when introductory loading content disappears', async t => {
  const load = createLoader({ ...baseMocks, '@/stores/session': dashboardSession({ id: '1', name: 'Site', domain: 'site.test' }) });
  const { Explore } = load('src/features/explore/explore-screen.tsx');
  const overview = deferred(); let tree;
  await act(async () => { tree = create(React.createElement(Explore, { loadOverview: () => overview.promise, loadTraffic: async () => [] })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const scroll = () => tree.root.findAllByType('ScrollView').find(node => node.props.stickyHeaderIndices);
  assert.deepEqual(scroll().props.stickyHeaderIndices, [1, 3, 5, 7, 9, 11, 13]);
  await act(async () => overview.resolve({ users: 1, pageviews: 1 }));
  assert.deepEqual(scroll().props.stickyHeaderIndices, [0, 2, 4, 6, 8, 10, 12]);
  const children = scroll().children;
  assert.deepEqual(scroll().props.stickyHeaderIndices.map(index => text(children[index])), ['Traffic', 'Referrers', 'Content', 'Technology', 'Locations', 'Events', 'Weekly Trends']);
  for (const icon of ['Link2', 'Laptop', 'MousePointerClick', 'ChartNoAxesColumn']) assert.equal(tree.root.findByType(icon).props.color, colors.muted);
});

test('Dashboard and Explore share date changes while chart requests belong only to Explore', async () => {
  const Context = React.createContext(null);
  const site = { id: 'site-1', name: 'Site', domain: 'site.test' };
  const overviewRequests = []; const trafficRequests = []; const referrerRequests = []; const routes = [];
  const points = [{ time: '2026-01-01 00:00:00', users: 4, pageviews: 7 }];
  const load = createLoader({ ...baseMocks,
    'expo-router': { ...baseMocks['expo-router'], Link, useRouter: () => ({ push: path => routes.push(path), navigate: path => routes.push(path), dismissTo: path => routes.push(path) }) },
    '@/stores/session': { useSession: () => React.use(Context) },
    '@/api/rybbit/client': {
      getOverview: async (context, signal) => { overviewRequests.push({ context, signal }); return { users: 4, pageviews: 7 }; },
      getPreviousOverview: async () => null,
      getTraffic: async (context, signal) => { trafficRequests.push({ context, signal }); return points; },
    },
    '@/api/rybbit/breakdown': { ...baseMocks['@/api/rybbit/breakdown'],
      getBreakdown: async (query, signal) => { referrerRequests.push({ query, signal }); return { items: [], totalCount: 0, nextPage: null }; },
    },
  });
  const Dashboard = load('src/features/overview/overview-screen.tsx').default;
  const Explore = load('src/features/explore/explore-screen.tsx').default;
  function App({ tab }) {
    const [dateRange, selectDateRange] = React.useState({ preset: 'today' });
    const analyticsContext = React.useMemo(() => ({ serverUrl: 'https://example.test', siteId: site.id, dateRange, timeZone: 'UTC', filters: [] }), [dateRange]);
    return React.createElement(Context, { value: { site, dateRange, selectDateRange, analyticsContext, timeZone: 'UTC' } },
      React.createElement('DashboardTab', { hidden: tab !== 'dashboard' }, React.createElement(Dashboard)),
      tab === 'explore' ? React.createElement(Explore) : null);
  }
  let tree;
  await act(async () => { tree = create(React.createElement(App, { tab: 'dashboard' })); });
  assert.equal(trafficRequests.length, 0); assert.equal(referrerRequests.length, 0);
  await act(async () => { tree.update(React.createElement(App, { tab: 'explore' })); });
  assert.equal(trafficRequests.length, 1); assert.equal(referrerRequests.length, 1);
  await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Open Traffic details' }).props.onPress(); });
  await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Open full Traffic chart' }).props.onPress(); });
  assert.deepEqual(routes, ['/traffic', '/traffic']);
  const oldSignal = trafficRequests[0].signal;
  await act(async () => { datePicker(tree).props.onValueChange('last-7-days'); });
  assert.equal(oldSignal.aborted, true);
  assert.deepEqual(trafficRequests.at(-1).context.dateRange, { preset: 'last-7-days' });
  assert.deepEqual(referrerRequests.at(-1).query.context.dateRange, { preset: 'last-7-days' });
  assert.deepEqual(overviewRequests.at(-1).context.dateRange, { preset: 'last-7-days' });
  const beforeRefresh = [overviewRequests.length, trafficRequests.length, referrerRequests.length];
  await act(async () => { refreshControl(tree).props.onRefresh(); });
  assert.deepEqual([overviewRequests.length, trafficRequests.length, referrerRequests.length], beforeRefresh.map(count => count + 1));
  await act(async () => { tree.update(React.createElement(App, { tab: 'dashboard' })); });
  assert.equal(datePicker(tree).props.selectedValue, 'last-7-days');
  assert.doesNotMatch(text(tree.toJSON()), /Traffic|Referrers/);
  await act(async () => tree.unmount());
});

test('Referrers preview failure keeps Explore traffic usable and can be retried', async () => {
  const load = createLoader({ ...baseMocks,
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }),
  });
  const { Explore } = load('src/features/explore/explore-screen.tsx');
  const pending = []; const signals = [];
  const loadReferrers = (_query, signal) => { const next = deferred(); pending.push(next); signals.push(signal); return next.promise; };
  let tree; await act(async () => { tree = create(React.createElement(Explore, {
    loadOverview: async () => ({ users: 12, pageviews: 15, sessions: 13 }), loadTraffic: async () => [], loadReferrers,
  })); });
  await act(async () => { pending[0].reject(new Error('Referrers unavailable')); });
  assert.match(text(tree.toJSON()), /Visitors12/);
  assert.match(text(tree.toJSON()), /Referrers unavailableTry referrers again/);
  await act(async () => { button(tree, 'Try referrers again').props.onPress(); });
  await act(async () => { pending[1].resolve({ items: [{ value: 'search.example', count: 2, percentage: 100 }], totalCount: 1, page: 1, limit: 5, nextPage: null }); });
  assert.match(text(tree.toJSON()), /search\.example2/);
  assert.doesNotMatch(text(tree.toJSON()), /View all/);
  assert.doesNotMatch(text(tree.toJSON()), /Referrers unavailable/);
  await act(async () => tree.unmount());
  assert.equal(signals[0].aborted, true);
});

test('Referrers detail loads, scales, paginates, refreshes, and follows the shared date range', async () => {
  const load = createLoader({ ...baseMocks,
    'expo-router': { Link, Redirect: 'Redirect' },
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }),
  });
  const Referrers = load('src/features/referrers/referrers-screen.tsx').default;
  const pending = []; const requests = [];
  const loader = (query, signal) => {
    const next = deferred(); pending.push(next); requests.push({ query, signal }); return next.promise;
  };
  let tree;
  await act(async () => { tree = create(React.createElement(Referrers, { loadBreakdown: loader })); });
  assert.equal(tree.root.findByProps({ accessibilityLabel: 'Loading referrers…' }).props.accessibilityRole, 'progressbar');
  assert.deepEqual(requests[0].query, {
    context: { serverUrl: 'https://example.test', siteId: 'site-1', dateRange: { preset: 'today' }, timeZone: 'UTC', filters: [] },
    dimension: 'referrer', limit: 25,
  });
  await act(async () => { pending[0].resolve({
    items: [
      { value: 'a-very-long-referrer-domain.example', count: 1234, percentage: 80 },
      { value: 'search.example', count: 250, percentage: 20 },
    ], totalCount: 3, page: 1, limit: 25, nextPage: 2,
  }); });
  assert.match(text(tree.toJSON()), /Where sessions came from for the selected range\.Sessions/);
  assert.match(text(tree.toJSON()), /a-very-long-referrer-domain\.example1,234search\.example250/);
  assert.match(text(tree.toJSON()), /Showing 2 of 3 referrers/);
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'a-very-long-referrer-domain.example, 1,234 sessions' }));
  const widths = tree.root.findAll(node => node.props.accessible === false && Array.isArray(node.props.style) && node.props.style.some(value => value?.width))
    .map(node => node.props.style.find(value => value?.width).width);
  assert.deepEqual(widths, ['100%', '25%']);

  await act(async () => { tree.root.findByType('FlatList').props.onEndReached(); });
  assert.equal(requests[1].query.page, 2);
  await act(async () => { pending[1].resolve({
    items: [{ value: 'newsletter.example', count: 100, percentage: 8 }], totalCount: 3, page: 2, limit: 25, nextPage: null,
  }); });
  assert.match(text(tree.toJSON()), /newsletter\.example100Showing 3 of 3 referrers/);

  await act(async () => { tree.root.findByType('FlatList').props.onRefresh(); });
  assert.equal(tree.root.findByType('FlatList').props.refreshing, true);
  assert.match(text(tree.toJSON()), /a-very-long-referrer-domain\.example/);
  await act(async () => { pending[2].resolve({
    items: [{ value: 'fresh.example', count: 40, percentage: 100 }], totalCount: 1, page: 1, limit: 25, nextPage: null,
  }); });
  assert.doesNotMatch(text(tree.toJSON()), /search\.example/);
  assert.match(text(tree.toJSON()), /fresh\.example40Showing 1 of 1 referrers/);

  await act(async () => { datePicker(tree).props.onValueChange('last-7-days'); });
  assert.deepEqual(requests[3].query.context.dateRange, { preset: 'last-7-days' });
  assert.equal(tree.root.findByProps({ accessibilityLabel: 'Loading referrers…' }).props.accessibilityRole, 'progressbar');
  await act(async () => { pending[3].resolve({ items: [], totalCount: 0, page: 1, limit: 25, nextPage: null }); });
  assert.match(text(tree.toJSON()), /No attributed referrers were recorded.*Direct-only sessions are not included/);
  await act(async () => tree.unmount());
});

test('Referrers detail retries failures and cancels work when leaving the screen', async () => {
  const load = createLoader({ ...baseMocks,
    'expo-router': { Link, Redirect: 'Redirect' },
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }),
  });
  const Referrers = load('src/features/referrers/referrers-screen.tsx').default;
  const pending = []; const signals = [];
  const loader = (_query, signal) => { const next = deferred(); pending.push(next); signals.push(signal); return next.promise; };
  let tree;
  await act(async () => { tree = create(React.createElement(Referrers, { loadBreakdown: loader })); });
  await act(async () => { pending[0].reject(new Error('Referrers unavailable')); });
  assert.match(text(tree.toJSON()), /Unable to load dataReferrers unavailableTry again/);
  await act(async () => { button(tree, 'Try again').props.onPress(); });
  assert.equal(tree.root.findByType('FlatList').props.refreshing, true);
  await act(async () => tree.unmount());
  assert.equal(signals[1].aborted, true);
});

test('the full sources list starts in the requested dimension and cancels its paging when switching tabs', async t => {
  const load = createLoader({ ...baseMocks,
    'expo-router': { Link, Redirect: 'Redirect' },
    '@/stores/session': dashboardSession({ id: 'site-1', name: 'Site', domain: 'site.test' }),
  });
  const Referrers = load('src/features/referrers/referrers-screen.tsx').default;
  const requests = [];
  const nextPage = deferred();
  const loadBreakdown = async (query, signal) => {
    requests.push({ query, signal });
    if (query.page === 2) return nextPage.promise;
    const value = query.dimension === 'utm_content' ? 'domain-shaped.example.com' : 'Direct';
    return { items: [{ value, count: 6, percentage: 100 }], totalCount: 2, nextPage: 2 };
  };
  let tree;
  await act(async () => { tree = create(React.createElement(Referrers, { initialDimension: 'utm_content', loadBreakdown })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  assert.equal(requests[0].query.dimension, 'utm_content');
  assert.equal(tree.root.findByProps({ accessibilityLabel: 'UTM' }).props.accessibilityState.selected, true);
  assert.equal(tree.root.findByProps({ accessibilityLabel: 'domain-shaped.example.com, 6 sessions' }).findAllByType('Image').length, 0);
  await act(async () => { tree.root.findByType('FlatList').props.onEndReached(); });
  assert.equal(requests[1].query.page, 2);
  await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Channels' }).props.onPress(); });
  assert.equal(requests[1].signal.aborted, true);
  assert.equal(requests[2].query.dimension, 'channel');
  await act(async () => nextPage.resolve({ items: [{ value: 'stale UTM', count: 1, percentage: 10 }], totalCount: 2, nextPage: null }));
  assert.doesNotMatch(text(tree.toJSON()), /domain-shaped|stale UTM/);
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Direct, 6 sessions' }));
});

test('tab screens do not double-apply navigator safe areas or automatic scroll insets', async () => {
  const load = createLoader(baseMocks);
  const { Screen } = load('src/components/screen.tsx');
  let tree;
  await act(async () => { tree = create(React.createElement(Screen, { title: 'Dashboard', description: 'Site', navigationHeader: true, tabScreen: true })); });
  assert.equal(tree.root.findByType('SafeAreaView').props.edges.top, 'off');
  assert.equal(tree.root.findByType('SafeAreaView').props.edges.bottom, 'off');
  assert.equal(tree.root.findByType('ScrollView').props.contentInsetAdjustmentBehavior, 'never');
  assert.equal(tree.root.findByType('ScrollView').props.automaticallyAdjustContentInsets, false);
  await act(async () => { tree.update(React.createElement(Screen, { title: 'Connect', description: 'Connection' })); });
  assert.equal(tree.root.findByType('SafeAreaView').props.edges.top, 'additive');
  assert.equal(tree.root.findByType('SafeAreaView').props.edges.bottom, 'additive');
  await act(async () => tree.unmount());
});

test('Settings, Dashboard and Realtime use their own stack headers', async () => {
  let segments = ['(tabs)', 'overview'];
  let session = { ready: true, serverUrl: 'https://example.test', site: { id: '1' } };
  const Tabs = Object.assign(({ children }) => React.createElement('Tabs', null, children), { Screen: 'TabScreen' });
  const Stack = Object.assign(() => null, { Screen: 'StackScreen' });
  const load = createLoader({ ...baseMocks,
    'expo-router': { Tabs, Redirect: 'Redirect', useSegments: () => segments },
    'expo-router/stack': { Stack },
    '@/stores/session': { useSession: () => session },
  });
  const Layout = load('src/app/(tabs)/_layout.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Layout)); });
  assert.deepEqual(tree.root.findAllByType('TabScreen').map(screen => screen.props.name), ['overview', 'realtime', 'explore', 'settings']);
  for (const [route, title] of [['overview', 'Dashboard'], ['settings', 'Settings'], ['realtime', 'Realtime'], ['explore', 'Explore'], ['overview', 'Dashboard']]) {
    for (const path of [['(tabs)', route], ['(tabs)', route, 'index']]) {
      segments = path;
      await act(async () => { tree.update(React.createElement(Layout)); });
      assert.deepEqual(tree.root.findByType('StackScreen').props.options,
        { title, headerShown: process.env.EXPO_OS !== 'ios' && route === 'explore' });
    }
  }
  segments = ['(tabs)', 'settings', 'ai-provider', 'openrouter'];
  await act(async () => { tree.update(React.createElement(Layout)); });
  assert.deepEqual(tree.root.findByType('StackScreen').props.options, { title: 'Settings', headerShown: false });
  segments = ['(tabs)', 'overview', 'reports', '[reportId]'];
  await act(async () => { tree.update(React.createElement(Layout)); });
  assert.deepEqual(tree.root.findByType('StackScreen').props.options, { title: 'Dashboard', headerShown: false });
  segments = ['(tabs)', 'realtime', 'visitors', '[visitorId]'];
  await act(async () => { tree.update(React.createElement(Layout)); });
  assert.deepEqual(tree.root.findByType('StackScreen').props.options, { title: 'Realtime', headerShown: false });

  session = { ready: false, serverUrl: null, site: null };
  await act(async () => { tree.update(React.createElement(Layout)); });
  assert.equal(tree.root.findByType('ActivityIndicator').props.accessibilityLabel, 'Loading connection');
  for (const [serverUrl, expectedRoute] of [[null, '/connect'], ['https://example.test', '/sites']]) {
    session = { ready: true, serverUrl, site: null };
    await act(async () => { tree.update(React.createElement(Layout)); });
    assert.equal(tree.root.findByType('Redirect').props.href, expectedRoute);
    assert.equal(tree.root.findAllByType('TabScreen').length, 0);
  }
  await act(async () => tree.unmount());
});


test('chart inspection exposes exact values and supports bounded accessibility navigation', async t => {
  const { TrendChart, trafficSeries } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const points = [7, 13, 21].map((users, hour) => ({ time: `2000-01-01 0${hour}:00:00`, users, pageviews: users * 2 }));
  let tree;
  await act(async () => { tree = create(React.createElement(TrendChart, {
    points, bucket: 'hour', series: trafficSeries, interactive: true, accessibilityLabel: 'Inspect traffic',
    comparisonValues: [20, 40, 60], comparisonLabel: 'Yesterday',
  })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const control = () => tree.root.findByProps({ accessibilityRole: 'adjustable' });
  await act(async () => control().props.onPress({ nativeEvent: { locationX: 160 } }));
  assert.match(control().props.accessibilityValue.text, /01:00:00.*Pageviews: 26.*Visitors: 13/);
  assert.match(text(tree.toJSON()), /Yesterday: 40/);
  await act(async () => control().props.onPress({ nativeEvent: {} }));
  assert.equal(control().props.accessibilityValue.now, 1, 'accessibility activation without coordinates retains a valid bucket');
  await act(async () => control().props.onPress({ nativeEvent: { offsetX: 160 } }));
  assert.equal(control().props.accessibilityValue.now, 1, 'web pointer offset selects the same bucket');
  await act(async () => control().props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
  assert.equal(control().props.accessibilityValue.now, 2);
  await act(async () => control().props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
  assert.equal(control().props.accessibilityValue.now, 2);
  await act(async () => control().props.onPress({ nativeEvent: { locationX: -100 } }));
  assert.equal(control().props.accessibilityValue.now, 0);
  await act(async () => control().props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
  assert.equal(control().props.accessibilityValue.now, 0);
});

test('Today inspection uses bucket intervals and prevents selecting future or artificial midnight values', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-10-18T13:30:00Z') });
  const { TrendChart, visitorsSeries } = createLoader(baseMocks)('src/features/overview/traffic-chart.tsx');
  const points = Array.from({ length: 22 }, (_, hour) => ({ time: `2026-10-18 ${String(hour).padStart(2, '0')}:00:00`, users: hour + 1, pageviews: 2 }));
  let tree;
  await act(async () => { tree = create(React.createElement(TrendChart, {
    points, bucket: 'hour', series: visitorsSeries, fullDay: true, timeZone: 'Asia/Hong_Kong', interactive: true,
    accessibilityLabel: 'Today visitors',
  })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const control = () => tree.root.findByProps({ accessibilityRole: 'adjustable' });
  await act(async () => control().props.onPress({ nativeEvent: { locationX: 9999 } }));
  assert.equal(control().props.accessibilityValue.now, 22);
  assert.match(control().props.accessibilityValue.text, /21:00–22:00.*In progress.*Visitors: 22/);
  await act(async () => control().props.onPress({ nativeEvent: { locationX: 0 } }));
  assert.equal(control().props.accessibilityValue.now, 1);
  assert.match(control().props.accessibilityValue.text, /00:00–01:00.*Visitors: 1/);
  assert.doesNotMatch(control().props.accessibilityValue.text, /In progress/);
});

test('empty charts have no inspection control and large text stacks all six dashboard metrics', async t => {
  const load = createLoader({ ...baseMocks,
    'react-native': { ...native, useWindowDimensions: () => ({ width: 320, height: 568, fontScale: 1.8 }) },
    '@/stores/session': dashboardSession({ id: '1', name: 'Site', domain: 'site.test' }),
  });
  const { TrendChart, visitorsSeries } = load('src/features/overview/traffic-chart.tsx');
  const { Dashboard } = load('src/features/overview/overview-screen.tsx');
  const { MetricCard } = load('src/components/analytics-ui.tsx');
  let chart, dashboard;
  await act(async () => {
    chart = create(React.createElement(TrendChart, { points: [], bucket: 'day', series: visitorsSeries, interactive: true, accessibilityLabel: 'Empty traffic' }));
    dashboard = create(React.createElement(Dashboard, { loadOverview: async () => ({ users: 1234, sessions: 1500 }) }));
  });
  t.after(async () => { await act(async () => { chart.unmount(); dashboard.unmount(); }); });
  assert.equal(chart.root.findAllByProps({ accessibilityRole: 'adjustable' }).length, 0);
  assert.equal(dashboard.root.findAllByType(MetricCard).length, 6);
  assert.ok(dashboard.root.findAllByType(MetricCard).every(card => card.props.singleColumn));
});

test('Sessions anchors to the second chart after loading, with all six charts inspectable and expandable', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-10-20T01:30:00Z') });
  const originalFrame = global.requestAnimationFrame;
  let nextFrame;
  global.requestAnimationFrame = callback => { nextFrame = callback; return 1; };
  t.after(() => { global.requestAnimationFrame = originalFrame; });
  const load = createLoader({ ...baseMocks, '@/stores/session': dashboardSession({ id: '1', name: 'Site', domain: 'site.test' }) });
  const Detail = load('src/features/metrics/metric-detail-screen.tsx').default;
  const overview = { users: 99, sessions: 19, pageviews: 40, pages_per_session: 1.6, bounce_rate: 87.2, session_duration: 64 };
  const points = [{ time: '2026-10-20 00:00:00', ...overview }];
  const yesterday = [{ ...points[0], time: '2026-10-19 00:00:00', users: 500, sessions: 10 }];
  const pending = deferred();
  const offsets = [];
  let tree;
  await act(async () => {
    tree = create(React.createElement(Detail, { anchor: 'sessions', loadDetail: () => pending.promise }), {
      createNodeMock: ({ type }) => type === 'ScrollView' ? { scrollTo: offset => offsets.push(offset) } : null,
    });
  });
  assert.equal(tree.root.findAllByType('Svg').length, 0);
  await act(async () => pending.resolve({ overview, points, yesterday, comparisonError: null }));
  assert.deepEqual(tree.root.findAll(node => node.type === 'View' && node.props.nativeID?.startsWith('metric-'))
    .map(node => node.props.nativeID),
  ['metric-visitors', 'metric-sessions', 'metric-pageviews', 'metric-pages_per_session', 'metric-bounce_rate', 'metric-avg_session_duration']);
  const section = metric => tree.root.findByProps({ nativeID: `metric-${metric}` });
  assert.equal(section('visitors').props.onLayout, undefined);
  assert.equal(section('pageviews').props.onLayout, undefined);
  section('sessions').props.onLayout({ nativeEvent: { layout: { y: 420 } } });
  assert.deepEqual(offsets, []);
  nextFrame();
  assert.deepEqual(offsets, [{ y: 408, animated: false }]);
  nextFrame = null;
  section('sessions').props.onLayout({ nativeEvent: { layout: { y: 460 } } });
  assert.equal(nextFrame, null, 'a later layout pass must not move the user back to the anchor');

  for (const [metric, label, expected] of [
    ['visitors', 'Unique Users', '99'], ['sessions', 'Sessions', '19'], ['pageviews', 'Pageviews', '40'],
    ['pages_per_session', 'Pages per Session', '1.6'], ['bounce_rate', 'Bounce Rate', '87.2%'],
    ['avg_session_duration', 'Session Duration', '1m 4s'],
  ]) {
    assert.ok(text(section(metric)).includes(`${label}${expected}`));
    const chart = () => section(metric).findByProps({ accessibilityRole: 'adjustable' });
    await act(async () => chart().props.onPress({ nativeEvent: { locationX: 13 } }));
    assert.ok(chart().props.accessibilityValue.text.includes(`${label}: ${expected}`));
    await act(async () => section(metric).findByProps({ accessibilityLabel: `Expand ${label} chart` }).props.onPress());
    assert.equal(tree.root.findAllByType('Svg').length, 7);
    assert.ok(text(tree.root.findByType('Modal')).includes(`${label} trend`));
    await act(async () => tree.root.findByType('Modal').props.onRequestClose());
  }
  await act(async () => tree.unmount());
});

test('an older Rybbit server can omit individual series or comparisons without hiding available charts', async () => {
  const load = createLoader({ ...baseMocks, '@/stores/session': dashboardSession({ id: '1', name: 'Site', domain: 'site.test' }) });
  const Detail = load('src/features/metrics/metric-detail-screen.tsx').default;
  const overview = { users: 4, pageviews: 5, sessions: 7 };
  const points = [{ time: '2026-01-01 00:00:00', ...overview }];
  const yesterday = [{ time: '2025-12-31 00:00:00', users: 3, pageviews: 4 }];
  let tree;
  await act(async () => {
    tree = create(React.createElement(Detail, { anchor: 'bounce_rate', loadDetail: async () => ({ overview, points, yesterday, comparisonError: null }) }));
  });
  assert.equal(tree.root.findAllByType('Svg').length, 3);
  assert.match(text(tree.root.findByProps({ nativeID: 'metric-bounce_rate' })), /trend is unavailable/);
  assert.match(text(tree.root.findByProps({ nativeID: 'metric-sessions' })), /Yesterday comparison unavailable/);
  assert.doesNotMatch(text(tree.root.findByProps({ nativeID: 'metric-visitors' })), /Yesterday comparison unavailable/);
  await act(async () => tree.unmount());
});

test('Explore source and browser clicks requery every section, cancel old requests and expose removable shared filters', async t => {
  const Session = React.createContext(null);
  const requests = [];
  const remember = (kind, context, signal) => requests.push({ kind, context, signal });
  const load = createLoader({ ...baseMocks,
    '@/stores/session': { useSession: () => React.use(Session) },
    '@/api/rybbit/client': {
      ...baseMocks['@/api/rybbit/client'],
      getOverview: async (context, signal) => { remember('overview', context, signal); return { users: 7, pageviews: 11 }; },
      getTraffic: async (context, signal) => { remember('traffic', context, signal); return []; },
    },
    '@/api/rybbit/breakdown': { ...baseMocks['@/api/rybbit/breakdown'], getBreakdown: async ({ context }, signal) => {
      remember('referrer', context, signal);
      return { items: [{ value: 'google.com', count: 7, percentage: 100 }], totalCount: 1, nextPage: null };
    } },
    '@/api/rybbit/explore-charts': { ...baseMocks['@/api/rybbit/explore-charts'],
      getExploreRanking: async (context, kind, signal) => { remember(kind, context, signal); return { items: kind === 'browser' ? [{ value: 'IE11', count: 7, percentage: 100 }] : [], totalCount: kind === 'browser' ? 1 : 0, nextPage: null }; },
      getWeeklyTrend: async (context, signal) => { remember('weekly', context, signal); return []; },
    },
  });
  const Explore = load('src/features/explore/explore-screen.tsx').default;
  const Overview = load('src/features/overview/overview-screen.tsx').default;
  function App({ dashboard = false }) {
    const [filters, selectFilters] = React.useState([]);
    const site = React.useMemo(() => ({ id: '1', name: 'Site', domain: 'site.test' }), []);
    const dateRange = React.useMemo(() => ({ preset: 'today' }), []);
    const analyticsContext = React.useMemo(() => ({ serverUrl: 'https://example.test', siteId: '1', dateRange, timeZone: 'UTC', filters }), [filters, dateRange]);
    return React.createElement(Session, { value: { site, dateRange, timeZone: 'UTC', analyticsContext, filters, selectFilters, selectDateRange: () => {} } }, React.createElement(dashboard ? Overview : Explore));
  }
  let tree;
  await act(async () => { tree = create(React.createElement(App)); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const initial = requests.slice();
  assert.equal(initial.length, 8);
  async function click(label) {
    await act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label).props.onPress());
  }
  await click('google.com, 7 sessions');
  assert.equal(initial.every(request => request.signal.aborted), true);
  let current = requests.slice(-8);
  assert.equal(current.every(request => JSON.stringify(request.context.filters) === JSON.stringify([{ parameter: 'referrer', type: 'equals', value: ['google.com'] }])), true);
  assert.ok(tree.root.findByProps({ accessibilityLabel: 'Remove filter Source: google.com' }));
  await click('IE11, 7 sessions');
  current = requests.slice(-8);
  assert.equal(current.every(request => request.context.filters.length === 2), true);
  assert.deepEqual(current[0].context.filters.at(-1), { parameter: 'browser', type: 'equals', value: ['IE11'] });
  await click('Remove filter Source: google.com');
  assert.deepEqual(requests.at(-1).context.filters, [{ parameter: 'browser', type: 'equals', value: ['IE11'] }]);
  await act(async () => tree.update(React.createElement(App, { dashboard: true })));
  assert.match(text(tree.toJSON()), /Browser: IE11/);
  await click('Clear all filters');
  assert.deepEqual(requests.at(-1).context.filters, []);
  assert.doesNotMatch(text(tree.toJSON()), /Browser: IE11/);
});

test('complete source and browser lists use raw row values and keep filters removable after an empty response', async t => {
  for (const parameter of ['referrer', 'browser']) {
    const Session = React.createContext(null);
    const requests = [];
    const value = parameter === 'referrer' ? 'google.com' : 'IE11';
    const load = createLoader({ ...baseMocks, '@/stores/session': { useSession: () => React.use(Session) } });
    const Detail = load(parameter === 'referrer' ? 'src/features/referrers/referrers-screen.tsx' : 'src/features/explore/chart-detail-screen.tsx').default;
    const request = async (context, signal) => {
      requests.push({ context, signal });
      return { items: context.filters.length ? [] : [{ value, count: 7, percentage: 100 }], totalCount: context.filters.length ? 0 : 1, nextPage: null };
    };
    const props = parameter === 'referrer'
      ? { loadBreakdown: ({ context }, signal) => request(context, signal) }
      : { section: 'technology', kind: 'browser', loadRanking: (context, kind, signal) => request(context, signal) };
    function App() {
      const [filters, selectFilters] = React.useState([]);
      const analyticsContext = React.useMemo(() => ({ serverUrl: 'https://example.test', siteId: '1', dateRange: { preset: 'today' }, timeZone: 'UTC', filters }), [filters]);
      return React.createElement(Session, { value: { site: { id: '1', name: 'Site', domain: 'site.test' }, dateRange: analyticsContext.dateRange, timeZone: 'UTC', analyticsContext, selectFilters, selectDateRange: () => {} } }, React.createElement(Detail, props));
    }
    let tree;
    await act(async () => { tree = create(React.createElement(App)); });
    const original = requests[0];
    await act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === `${value}, 7 sessions`).props.onPress());
    assert.equal(original.signal.aborted, true);
    assert.deepEqual(requests.at(-1).context.filters, [{ parameter, type: 'equals', value: [value] }]);
    const label = `Remove filter ${parameter === 'referrer' ? 'Source' : 'Browser'}: ${value}`;
    assert.ok(tree.root.findByProps({ accessibilityLabel: label }));
    await act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label).props.onPress());
    assert.deepEqual(requests.at(-1).context.filters, []);
    await act(async () => tree.unmount());
  }
});
