const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

const { lightColors: colors } = createLoader()('src/constants/theme.ts');
const { resolveAiReportPeriod } = createLoader()('src/features/overview/ai-report-period.ts');
const config = { provider: 'ollama', baseUrl: 'https://ollama.example.test', model: 'fixture-chat', apiKey: 'fixture-key' };
const defaultConnectionId = 'fixture-connection';
const context = {
  serverUrl: 'https://analytics.example.test', siteId: 'fixture-site',
  dateRange: { preset: 'custom', startDate: '2026-11-17', endDate: '2026-11-18' },
  timeZone: 'UTC', filters: [],
};
const reports = {
  previous: 'The selected period recorded 20 unique users.',
  replacement: 'The selected period had 20 visitors in total.',
};
const reportInput = {
  overview: { users: 20 }, previousOverview: null, dateRange: context.dateRange, timeZone: context.timeZone,
  requestedAt: Date.parse('2026-11-19T12:00:00Z'), filtered: false,
};

class FixtureOllamaError extends Error {
  constructor(message, httpStatus) {
    super(message);
    this.httpStatus = httpStatus;
  }
}

function renderedText(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  const children = Array.isArray(node) ? node : node?.children ?? [];
  return children.map(renderedText).join('');
}

async function mountCard(t, {
  storage = createLoader()('src/storage/ai-report-history.web.ts'),
  loadLegacy = async () => null,
  connectionId = defaultConnectionId,
  analytics = context,
  input = reportInput,
  generate = async () => reports.previous,
  language = 'en',
} = {}) {
  const requests = [];
  const load = createLoader({
    'react-native': { ActivityIndicator: 'ActivityIndicator', Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View',
      StyleSheet: { create: styles => styles }, useWindowDimensions: () => ({ width: 390, height: 844 }) },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 50, right: 0, bottom: 34, left: 0 }) },
    'lucide-react-native': { ChevronDown: 'ChevronDown', ChevronRight: 'ChevronRight', History: 'History', Sparkles: 'Sparkles' },
    '@/components/analytics-ui': { Surface: 'Surface', SectionHeading: 'SectionHeading' },
    '@/api/ollama/client': {
      OllamaError: FixtureOllamaError,
      generateOllamaReport: (...args) => { requests.push(args); return generate(...args); },
    },
    '@/api/openrouter/client': {
      OpenRouterError: class extends Error {},
      generateOpenRouterReport: () => assert.fail('The selected provider is Ollama'),
    },
    '@/api/rybbit/client': { getTraffic: async () => [] },
    '@/api/rybbit/breakdown': { getBreakdown: async () => ({ items: [] }) },
    '@/storage/ai-report': { loadAiReportConfig: async () => config },
    '@/storage/ai-report-cache': { loadCachedAiReport: loadLegacy },
    '@/storage/ai-report-history': storage,
    '@/stores/language': { useLanguage: () => ({ language, text: (english, chinese) => language === 'zh-Hans' ? chinese : english }) },
    '@/stores/theme': { useTheme: () => ({ colors, scheme: 'light' }) },
    './report-markdown': { ReportMarkdown: ({ text }) => React.createElement('Text', null, text) },
  });
  const { AiReportCard } = load('src/features/overview/ai-report-card.tsx');
  let tree;
  await act(async () => {
    tree = create(React.createElement(AiReportCard, { connectionId, context: analytics, input, waiting: input === null, onOpenSettings() {} }), {
      createNodeMock: ({ props }) => props.testID === 'ai-report-model'
        ? { measureInWindow: callback => callback(220, 670, 138, 44) } : null,
    });
  });
  let mounted = true;
  async function unmount() {
    if (!mounted) return;
    mounted = false;
    await act(async () => tree.unmount());
  }
  t.after(unmount);
  return {
    storage, requests, unmount, tree,
    savedReports: () => storage.listAiReportHistory({ connectionId, siteId: analytics.siteId }),
    text: () => renderedText(tree.toJSON()),
    async press(label, index = 0) {
      const buttons = tree.root.findAllByType('Pressable').filter(node => node.findAllByType('Text').some(text =>
        typeof text.props.children === 'string' && (typeof label === 'string' ? text.props.children === label : label.test(text.props.children))));
      const button = buttons[index];
      assert.ok(button, `Expected a ${label} button`);
      assert.equal(button.props.disabled ?? false, false);
      await act(async () => { button.props.onPress(); });
    },
  };
}

test('restores a generated report on reopening before metrics arrive without contacting the provider', async t => {
  const first = await mountCard(t);
  assert.equal(first.requests.length, 0);
  await first.press('Generate report');
  assert.equal(first.requests.length, 1);
  assert.match(first.text(), /20 unique users/);
  assert.deepEqual((await first.savedReports()).map(report => report.text), [reports.previous]);
  await first.unmount();

  const restored = await mountCard(t, { storage: first.storage, input: null });
  assert.match(restored.text(), /20 unique users/);
  assert.equal(restored.requests.length, 0);

  for (const scope of [
    { siteId: 'different-site' },
    { serverUrl: 'https://another.example.test' },
    { dateRange: { ...context.dateRange, endDate: '2026-11-19' } },
    { timeZone: 'Asia/Hong_Kong' },
    { filters: [{ parameter: 'country', type: 'equals', value: ['HK'] }] },
  ]) {
    const other = await mountCard(t, { storage: first.storage, input: null, analytics: { ...context, ...scope } });
    assert.doesNotMatch(other.text(), /20 unique users/);
    assert.equal(other.requests.length, 0);
  }
  const newConnection = await mountCard(t, { storage: first.storage, connectionId: 'new-connection', input: null });
  assert.doesNotMatch(newConnection.text(), /20 unique users/);
});

test('regeneration displays the newest report and previous reports remain readable without inference', async t => {
  let attempts = 0;
  const card = await mountCard(t, { generate: async () => attempts++ === 0 ? reports.previous : reports.replacement });
  await card.press('Generate report');
  await card.press('Generate again');

  assert.equal(card.requests.length, 2);
  assert.match(card.text(), /20 visitors in total/);
  assert.doesNotMatch(card.text(), /20 unique users/);
  assert.deepEqual((await card.savedReports()).map(report => report.text), [reports.replacement, reports.previous]);
  await card.press('Recent reports');
  await card.press(/^Custom Range/, 1);
  assert.equal(card.requests.length, 2);
  assert.match(card.text(), /fixture-chat/);
  assert.match(card.text(), /20 unique users/);
});

test('a saved report ends above a divided action row and tapping the model opens an anchored modal', async t => {
  const card = await mountCard(t, { language: 'zh-Hans' });
  await card.press('生成报告');
  const root = card.tree.root;
  const footer = root.findByProps({ testID: 'ai-report-footer' });
  const [regenerate, model] = footer.findAllByType('Pressable');
  assert.ok(regenerate.parent.findAllByType('Pressable').includes(model));
  assert.equal(regenerate.parent.props.style.flexDirection, 'row');
  assert.equal(regenerate.findByType('Text').props.children, '重新生成');
  assert.equal(model.findByType('Text').props.children, 'fixture-chat');
  assert.equal(footer.props.style[1].borderTopWidth, 1);
  assert.ok(card.text().indexOf(reports.previous) < card.text().indexOf('重新生成'));
  assert.doesNotMatch(card.text(), /ollama\.example\.test/);

  await act(async () => model.props.onPress());
  assert.equal(model.props.accessibilityState.expanded, true);
  const modal = root.findByType('Modal');
  assert.equal(modal.props.transparent, true);
  assert.equal(modal.props.presentationStyle, 'overFullScreen');
  const tip = modal.findByProps({ testID: 'ai-report-model-tip' });
  assert.equal(tip.props.style[1].left, 58);
  assert.equal(tip.props.style[2].bottom, 178);
  assert.match(card.text(), /Ollama · fixture-chat.*汇总分析数据将发送给 ollama\.example\.test/);
  assert.equal(card.requests.length, 1);

  await act(async () => modal.findByProps({ testID: 'ai-report-model-tip-backdrop' }).props.onPress());
  assert.equal(model.props.accessibilityState.expanded, false);
  assert.equal(root.findAllByType('Modal').length, 0);
  assert.doesNotMatch(card.text(), /ollama\.example\.test/);

  await act(async () => model.props.onPress());
  await act(async () => root.findByType('Modal').props.onRequestClose());
  assert.equal(root.findAllByType('Modal').length, 0);
});

test('a failed regeneration leaves the last report visible and available to restore', async t => {
  let attempts = 0;
  const card = await mountCard(t, { generate: async () => {
    if (attempts++ === 0) return reports.previous;
    throw new FixtureOllamaError('The model provider is busy.', 503);
  } });
  await card.press('Generate report');
  const originalHistory = await card.savedReports();
  await card.press('Generate again');

  assert.equal(card.requests.length, 2);
  assert.match(card.text(), /20 unique users/);
  assert.match(card.text(), /model provider is busy.*HTTP 503/i);
  assert.match(card.text(), /Try again/);
  assert.deepEqual(await card.savedReports(), originalHistory);
});

test('a canceled regeneration keeps the prior report and ignores a late provider result', async t => {
  let resolveLateReport;
  const lateReport = new Promise(resolve => { resolveLateReport = resolve; });
  let attempts = 0;
  const card = await mountCard(t, { generate: async () => attempts++ === 0 ? reports.previous : lateReport });
  await card.press('Generate report');
  const originalHistory = await card.savedReports();
  await card.press('Generate again');
  const [, , signal] = card.requests.at(-1);
  assert.equal(signal.aborted, false);

  await card.press('Cancel');
  assert.equal(signal.aborted, true);
  await act(async () => resolveLateReport('This response arrived after cancellation.'));

  assert.match(card.text(), /20 unique users/);
  assert.doesNotMatch(card.text(), /response arrived after cancellation/);
  assert.deepEqual(await card.savedReports(), originalHistory);
});

test('legacy results are marked and never added to history or read for a new connection', async t => {
  const mock = { text: 'Previous format', generatedAt: Date.now() };
  let lookups = 0;
  const loadLegacy = async key => { assert.match(key, /^[0-9a-f]{64}$/); lookups++; return mock; };
  const legacy = await mountCard(t, { connectionId: 'legacy-fixture', loadLegacy });
  assert.match(legacy.text(), /Legacy report.*Previous format/);
  assert.deepEqual(await legacy.savedReports(), []);
  assert.equal(legacy.requests.length, 0);
  const current = await mountCard(t, { loadLegacy });
  assert.doesNotMatch(current.text(), /Previous format/);
  assert.equal(lookups, 1);
});

test('stored report periods preserve analytics timezone boundaries across daylight saving and rolling windows', () => {
  const snapshot = Date.parse('2026-03-08T19:00:00Z');
  assert.deepEqual(resolveAiReportPeriod({ preset: 'today' }, 'America/Los_Angeles', snapshot), {
    periodStartMs: Date.parse('2026-03-08T08:00:00Z'), periodEndMs: Date.parse('2026-03-09T07:00:00Z'),
  });
  assert.deepEqual(resolveAiReportPeriod({ preset: 'last-30-minutes' }, 'UTC', snapshot), {
    periodStartMs: snapshot - 30 * 60_000, periodEndMs: snapshot,
  });
  assert.deepEqual(resolveAiReportPeriod({ preset: 'all-time' }, 'UTC', snapshot), { periodStartMs: null, periodEndMs: null });
});
