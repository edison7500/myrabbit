const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
const session = { session_id: 's1', user_id: 'visitor1', country: 'US', device_type: 'desktop', referrer: '', entry_page: '/', exit_page: '/pricing', pageviews: 3, events: 1, session_duration: 65, session_start: '2026-10-10T12:00:00Z', session_end: '2026-10-10T12:01:05Z' };
const api = createLoader({ '@/storage/connection': { loadConnection: async () => null } })('src/api/rybbit/realtime.ts');
test('sessions validate optional fields, reject malformed values and sort newest activity first', () => {
  const rows = api.parseRealtimeSessions({ data: [session, { ...session, session_id: 's2', session_end: '2026-10-10T12:02:00Z', events: null }] });
  assert.equal(rows[0].session_id, 's2'); assert.equal(rows[0].events, null); assert.equal(rows[1].browser, '');
  for (const bad of [{ data: null }, { data: [session, session] }, { data: [{ ...session, pageviews: '3' }] }, { data: [{ ...session, session_end: 'bad' }] }, { data: [{ ...session, events: -1 }] }]) assert.throws(() => api.parseRealtimeSessions(bad));
});
test('SQL session timestamps are UTC in every device timezone, preserving recent activity', () => {
  const { sessionIsActive } = createLoader()('src/features/realtime/session-presentation.ts');
  const originalTZ = process.env.TZ;
  try {
    for (const zone of ['Asia/Hong_Kong', 'America/Los_Angeles', 'UTC']) {
      process.env.TZ = zone;
      const [row] = api.parseRealtimeSessions({ data: [{ ...session,
        session_start: '2026-10-10 14:20:00', session_end: '2026-10-10 14:24:00.123456' }] });
      assert.equal(row.session_start, '2026-10-10T14:20:00.000Z');
      assert.equal(row.session_end, '2026-10-10T14:24:00.123Z');
      const now = Date.parse('2026-10-10T14:25:00Z');
      assert.equal(sessionIsActive(row.session_end, now), true);
      assert.equal(sessionIsActive(row.session_end, now + 5 * 60_000), false);
      assert.match(new Date(row.session_start).toLocaleTimeString('en-GB', { timeZone: 'Asia/Hong_Kong', hour12: false }), /^22:20/);
    }
  } finally {
    if (originalTZ === undefined) delete process.env.TZ;
    else process.env.TZ = originalTZ;
  }
});
test('session timestamps preserve explicit offsets and reject invalid calendar dates', () => {
  const { normalizeSessionTimestamp } = createLoader()('src/api/rybbit/session-timestamp.ts');
  assert.equal(normalizeSessionTimestamp('2026-10-10T22:24:00+08:00'), '2026-10-10T14:24:00.000Z');
  assert.equal(normalizeSessionTimestamp('2026-10-10T07:24:00-07:00'), '2026-10-10T14:24:00.000Z');
  assert.equal(normalizeSessionTimestamp('2026-10-10T14:24:00Z'), '2026-10-10T14:24:00.000Z');
  assert.equal(normalizeSessionTimestamp('2024-02-29 14:24:00'), '2024-02-29T14:24:00.000Z');
  for (const bad of ['2026-02-29 12:00:00', '2026-04-31 12:00:00', '2026-10-10 24:00:00', '2026-10-10', 'bad', null]) assert.throws(() => normalizeSessionTimestamp(bad));
});
test('sessions request uses the selected server and relative time independently of Dashboard range', async () => {
  let captured;
  const load = createLoader({ '@/storage/connection': { loadConnection: async () => ({ baseUrl: 'https://example.test', apiKey: 'synthetic' }) }, './request': { request: async (...args) => { captured = args; return { data: [session] }; } } });
  const { getRealtimeSessions } = load('src/api/rybbit/realtime.ts');
  const signal = new AbortController().signal;
  await getRealtimeSessions('https://example.test', 'site/1', signal);
  assert.match(captured[1], /^\/sites\/site%2F1\/sessions\?/);
  const query = new URLSearchParams(captured[1].split('?')[1]);
  assert.equal(query.get('past_minutes_start'), '30'); assert.equal(query.get('past_minutes_end'), '0'); assert.equal(query.get('limit'), '100'); assert.equal(captured[2], signal);
  await assert.rejects(getRealtimeSessions('https://changed.test', '1', signal), /connection changed/);
});
test('live visitors use the five-minute site count and validate the response', async () => {
  const config = { baseUrl: 'https://example.test', connectionId: 'current', apiKey: 'synthetic' };
  const signal = new AbortController().signal;
  let response = { count: 0 };
  const load = createLoader({
    '@/storage/connection': { loadConnection: async () => config },
    './request': { request: async (...args) => {
      assert.deepEqual(args, [config, '/sites/site%2F1/live-user-count?minutes=5', signal]);
      return response;
    } },
  });
  const { getLiveUserCount } = load('src/api/rybbit/realtime.ts');
  const read = () => getLiveUserCount(config.baseUrl, 'site/1', signal, config.connectionId);
  assert.equal(await read(), 0);
  response = { count: 145 };
  assert.equal(await read(), 145);
  for (response of [null, {}, { count: '23' }, { count: -1 }, { count: 1.5 }, { count: Infinity }]) {
    await assert.rejects(read(), /Unexpected live visitor count/);
  }
  await assert.rejects(getLiveUserCount(config.baseUrl, 'site/1', signal, 'other'), /connection changed/);
});
test('visitor formatting is stable, marks recent activity, and preserves unknown metrics', () => {
  const { visitorIdentity, sessionDuration, referrerLabel, sessionIsActive } = createLoader()('src/features/realtime/session-presentation.ts');
  assert.deepEqual(visitorIdentity('abc'), visitorIdentity('abc'));
  assert.equal(sessionDuration(null), '—'); assert.equal(sessionDuration(65), '1m 5s');
  assert.equal(referrerLabel(''), 'Direct'); assert.equal(referrerLabel('https://www.google.com/search'), 'google.com');
  assert.equal(sessionIsActive(session.session_end, Date.parse(session.session_end) + 299000), true);
  assert.equal(sessionIsActive(session.session_end, Date.parse(session.session_end) + 301000), false);
});
test('table pushes visitor details, preserves stale results, cancels in background and on blur', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let appChange; let signal; let fail = false; let calls = 0; let headerOptions = {}; let pending = null;
  let focused = true;
  let reducedMotion = false;
  let liveCount = 23;
  let countSignal;
  const pushed = [];
  const navigation = { setOptions: options => { headerOptions = { ...headerOptions, ...options }; } };
  const native = Object.fromEntries(['Text', 'View', 'Pressable', 'RefreshControl', 'ActivityIndicator'].map(n => [n, n]));
  native.StyleSheet = { create: s => s, hairlineWidth: 1 };
  native.useWindowDimensions = () => ({ width: 390 });
  native.AppState = { currentState: 'active', addEventListener: (_, callback) => { appChange = callback; return { remove() {} }; } };
  native.FlatList = ({ data, renderItem, ListHeaderComponent, ListEmptyComponent, ListFooterComponent, ...props }) => React.createElement('FlatList', props, ListHeaderComponent, data.length ? data.map(item => React.createElement(React.Fragment, { key: item.session_id }, renderItem({ item }))) : ListEmptyComponent, ListFooterComponent);
  const icons = Object.fromEntries(['ArrowRight', 'ChevronRight', 'Eye', 'Globe', 'Laptop', 'Link2', 'MousePointerClick', 'Rabbit', 'RefreshCw', 'Smartphone', 'Tablet'].map(n => [n, n]));
  const site = { id: '1', name: 'Test site' };
  const source = { serverUrl: 'https://example.test', connectionId: 'connection', siteId: site.id };
  const load = createLoader({ 'react-native': native, 'lucide-react-native': icons,
    'react-native-reanimated': { __esModule: true, default: { View: 'AnimatedView' }, useReducedMotion: () => reducedMotion },
    'expo-router': {
      useNavigation: path => { assert.equal(path, undefined); return navigation; },
      useRouter: () => ({ push: route => pushed.push({ route, seed: getRealtimeSessionSeed(source, route.params.sessionId) }) }),
      useFocusEffect: callback => React.useEffect(() => focused ? callback() : undefined, [callback, focused]),
    },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0 }) },
    '@/stores/session': { useSession: () => ({ ...source, site, timeZone: 'UTC' }) },
    '@/api/rybbit/realtime': {
      getRealtimeSessions: async () => [],
      getLiveUserCount: async (_, __, next) => {
        countSignal = next;
        if (liveCount === null) throw new Error('Unsupported endpoint');
        return liveCount;
      },
    },
  });
  const Table = load('src/features/realtime/realtime-screen.tsx').RealtimeTable;
  const { getRealtimeSessionSeed } = load('src/features/realtime/realtime-visitor-source.ts');
  const loader = async (_, __, next) => {
    signal = next;
    calls++;
    if (pending) return pending;
    if (fail) throw new Error('Server unavailable');
    const now = Date.now();
    return api.parseRealtimeSessions({ data: [
      { ...session, session_end: new Date(now).toISOString().replace('T', ' ').replace('Z', '') },
      { ...session, session_id: 'identified-session', identified_user_id: ' customer42 ', session_end: new Date(now - 1000).toISOString() },
      { ...session, session_id: 'legacy-session', user_id: null, session_end: new Date(now - 2000).toISOString() },
    ] });
  };
  let tree; await act(async () => { tree = create(React.createElement(Table, { loadSessions: loader })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const text = node => Array.isArray(node) ? node.map(text).join('') : typeof node === 'string' ? node : node?.children?.map(text).join('') ?? '';
  const read = () => text(tree.toJSON());
  assert.match(read(), /Test site23Last 30 minutes/);
  assert.equal(countSignal, signal);
  const badge = () => tree.root.findByProps({ accessibilityLabel: 'Active visitors in the last 5 minutes: 23' });
  assert.equal(badge().props.accessible, true);
  assert.equal(badge().parent.props.style.justifyContent, 'space-between');
  assert.equal(badge().findAllByType('AnimatedView').length, 1);
  reducedMotion = true;
  await act(async () => tree.update(React.createElement(Table, { loadSessions: loader })));
  assert.equal(badge().findAllByType('AnimatedView').length, 0);
  assert.match(read(), /Test site23Last 30 minutes/);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Refresh realtime visits' }).length, 0);
  assert.equal(headerOptions.headerRight().props.accessibilityLabel, 'Refresh realtime visits');
  assert.equal(headerOptions.headerRight().props.disabled, false);
  assert.equal(tree.root.findAllByType('Pressable').some(node => node.props.accessibilityLabel?.includes('recently active')), true);
  assert.match(read(), /3 recent sessions/); assert.match(read(), /\/pricing/);
  const rows = tree.root.findAllByType('Pressable');
  const visitorRoutes = [
    { visitorId: 'visitor1', sessionId: 's1' },
    { visitorId: ' customer42 ', sessionId: 'identified-session' },
    { visitorId: 'legacy-session', sessionId: 'legacy-session', sessionOnly: '1' },
  ];
  assert.equal(rows.length, visitorRoutes.length);
  for (const [index, params] of visitorRoutes.entries()) {
    const row = rows[index];
    assert.equal(row.props.accessibilityRole, 'button');
    assert.equal(row.props.accessibilityState, undefined);
    assert.equal(row.props.href, undefined);
    await act(async () => row.props.onPress());
    const { route, seed } = pushed[index];
    assert.deepEqual(route, { pathname: '/(tabs)/realtime/visitors/[visitorId]', params });
    assert.equal(seed?.session_id, params.sessionId);
    assert.equal(getRealtimeSessionSeed({ ...source, connectionId: 'other' }, params.sessionId), undefined);
    assert.equal(getRealtimeSessionSeed({ ...source, siteId: 'other' }, params.sessionId), undefined);
  }
  assert.doesNotMatch(read(), /Visitor ID|legacy-session|visitor1/);
  liveCount = null;
  await act(async () => headerOptions.headerRight().props.onPress());
  assert.match(read(), /Test siteLast 30 minutes/);
  assert.match(read(), /3 recent sessions/);
  assert.doesNotMatch(read(), /Showing the last successful update/);
  fail = true;
  await act(async () => headerOptions.headerRight().props.onPress());
  assert.match(read(), /Showing the last successful update/); assert.match(read(), /\/pricing/);
  await act(async () => appChange('background'));
  assert.equal(signal.aborted, true);
  fail = false;
  liveCount = 0;
  await act(async () => appChange('active'));
  assert.equal(calls, 4); assert.doesNotMatch(read(), /Server unavailable/);
  assert.match(read(), /Test site0Last 30 minutes/);
  const refreshProps = () => tree.root.findByType('FlatList').props.refreshControl.props;
  let finish;
  for (const trigger of ['automatic', 'navbar', 'pull']) {
    pending = new Promise(resolve => { finish = resolve; });
    await act(async () => {
      if (trigger === 'automatic') t.mock.timers.tick(30_000);
      else if (trigger === 'navbar') headerOptions.headerRight().props.onPress();
      else refreshProps().onRefresh();
    });
    assert.equal(headerOptions.headerRight().props.disabled, true, `${trigger} refresh rotates the navbar icon`);
    assert.equal(refreshProps().refreshing, trigger === 'pull', `${trigger} refresh only shows the pull indicator for a gesture`);
    await act(async () => finish(api.parseRealtimeSessions({ data: [session] })));
    pending = null;
    assert.equal(refreshProps().refreshing, false);
    assert.equal(headerOptions.headerRight().props.disabled, false);
  }
  focused = false;
  await act(async () => tree.update(React.createElement(Table, { loadSessions: loader })));
  assert.equal(signal.aborted, true);
  assert.equal(headerOptions.headerRight, undefined);
  assert.match(read(), /\/pricing/, 'the Realtime list keeps its previous results when a visitor opens');

  focused = true;
  await act(async () => tree.update(React.createElement(Table, { loadSessions: loader })));
  assert.equal(signal.aborted, false);
  assert.equal(headerOptions.headerRight().props.accessibilityLabel, 'Refresh realtime visits');
});

test('nested visitor details anchor to the Realtime list and reject invalid route parameters', async () => {
  let params = { visitorId: 'visitor1', sessionId: 's1' };
  const load = createLoader({
    'expo-router': { Redirect: 'Redirect', useLocalSearchParams: () => params },
    'expo-router/stack': { Stack: { Screen: 'StackScreen' } },
    '@/components/tab-stack': { TabStack: 'TabStack' },
    '@/features/realtime/visitor-detail-screen': { __esModule: true, default: 'VisitorDetails' },
  });
  const { default: Layout, unstable_settings } = load('src/app/(tabs)/realtime/_layout.tsx');
  const Route = load('src/app/(tabs)/realtime/visitors/[visitorId].tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(React.Fragment, null, React.createElement(Layout), React.createElement(Route))); });
  assert.equal(unstable_settings.anchor, 'index');
  assert.deepEqual(tree.root.findAllByType('StackScreen').map(({ props }) => props.name), ['index', 'visitors/[visitorId]', 'visitor-sessions', 'sessions/[sessionId]']);
  assert.deepEqual(tree.root.findByType('VisitorDetails').props, { visitorId: 'visitor1', sessionId: 's1', sessionOnly: false });

  params = { visitorId: 's1', sessionId: 's1', sessionOnly: '1' };
  await act(async () => tree.update(React.createElement(Route)));
  assert.equal(tree.root.findByType('VisitorDetails').props.sessionOnly, true);

  for (params of [{}, { visitorId: ['a', 'b'] }, { visitorId: 'a', sessionId: ['b', 'c'] }, { visitorId: 'a', sessionId: 'b', sessionOnly: '1' }]) {
    await act(async () => tree.update(React.createElement(Route)));
    assert.equal(tree.root.findByType('Redirect').props.href, '/(tabs)/realtime');
  }
  await act(async () => tree.unmount());
});

test('session detail route accepts one valid ID and rejects ambiguous or unsafe IDs', async () => {
  let params = { sessionId: 's11' };
  const load = createLoader({
    'expo-router': { Redirect: 'Redirect', useLocalSearchParams: () => params },
    '@/features/realtime/session-detail-screen': { __esModule: true, default: 'SessionDetails' },
  });
  const Route = load('src/app/(tabs)/realtime/sessions/[sessionId].tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Route)); });
  assert.deepEqual(tree.root.findByType('SessionDetails').props, params);
  for (const sessionId of [undefined, ' ', '.', '..', ['s1', 's2']]) {
    params = { sessionId };
    await act(async () => tree.update(React.createElement(Route)));
    assert.equal(tree.root.findByType('Redirect').props.href, '/(tabs)/realtime');
  }
  await act(async () => tree.unmount());
});

test('visitor session screen opens a sole match and keeps a one-row final page selectable', async () => {
  const target = { serverUrl: 'https://example.test', siteId: '1', userId: 'visitor1' };
  const context = { ...target, dateRange: { preset: 'yesterday' }, timeZone: 'UTC',
    filters: [{ parameter: 'browser', value: ['Chrome'], type: 'equals' }] };
  const query = { target, context, name: 'Example visitor', total: 11 };
  let rows = Array.from({ length: 10 }, (_, i) => ({ session_id: String(i) }));
  const load = createLoader({
    'expo-router': { Redirect: 'Redirect' },
    '@/components/screen': { Screen: 'Screen' },
    './visitor-sessions': { VisitorSessions: 'VisitorSessions' },
    '@/api/rybbit/realtime-visitor': {
      getRealtimeVisitorSessions: async (visitor, scope, page) => {
        assert.equal(visitor, target);
        assert.equal(scope, context);
        return page === 1 ? rows : [{ session_id: 'last' }];
      },
    },
  });
  const Page = load('src/features/realtime/visitor-sessions-screen.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Page, { query })); });
  const list = () => tree.root.findByType('VisitorSessions').props;
  assert.equal(tree.root.findByType('Screen').props.description, 'Example visitor · Yesterday · Filtered');
  assert.equal(list().resource.data.length, 10);
  await act(async () => list().onChange(2));
  assert.equal(list().resource.data[0].session_id, 'last');
  assert.equal(list().page, 2);
  rows = [];
  await act(async () => list().onChange(1));
  assert.deepEqual(list().resource.data, []);
  rows = [{ session_id: 'filtered-session' }];
  await act(async () => list().resource.reload());
  assert.deepEqual(tree.root.findByType('Redirect').props.href, {
    pathname: '/(tabs)/realtime/sessions/[sessionId]', params: { sessionId: 'filtered-session' },
  });
  await act(async () => tree.unmount());
});

test('visitor session history requires a matching site and connection in the active stack', async () => {
  const target = { serverUrl: 'https://example.test', connectionId: 'active', siteId: '1', userId: 'visitor1' };
  let query = null;
  const load = createLoader({
    'expo-router': { Redirect: 'Redirect' },
    '@/stores/session': { useSession: () => ({ ...target, site: { id: '1' } }) },
    '@/features/realtime/visitor-sessions-context': { useVisitorSessions: () => ({ query }) },
    '@/features/realtime/visitor-sessions-screen': { __esModule: true, default: 'History' },
  });
  const Route = load('src/app/(tabs)/realtime/visitor-sessions.tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Route)); });
  assert.equal(tree.root.findByType('Redirect').props.href, '/(tabs)/realtime');
  for (const change of [{ connectionId: 'other' }, { siteId: 'other' }, { serverUrl: 'https://other.test' }]) {
    query = { target: { ...target, ...change } };
    await act(async () => tree.update(React.createElement(Route)));
    assert.equal(tree.root.findByType('Redirect').props.href, '/(tabs)/realtime');
  }
  query = { target };
  await act(async () => tree.update(React.createElement(Route)));
  assert.equal(tree.root.findByType('History').props.query, query);
  await act(async () => tree.unmount());
});
