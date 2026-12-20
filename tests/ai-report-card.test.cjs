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
  traditional: '### 主要發現\n當前網頁瀏覽量較昨日同期增加 20%。',
  simplified: '### 主要发现\n当前网页浏览量较昨日同期增加 20%。',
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
  loadOverview = async () => ({ users: 20 }),
  loadPreviousOverview = async () => null,
  generate = async () => reports.previous,
  providerConfig = config,
  language = 'en',
} = {}) {
  const requests = [];
  const load = createLoader({
    'react-native': { ActivityIndicator: 'ActivityIndicator', Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View',
      StyleSheet: { create: styles => styles }, useWindowDimensions: () => ({ width: 390, height: 844 }) },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 50, right: 0, bottom: 34, left: 0 }) },
    'lucide-react-native': { History: 'History', Sparkles: 'Sparkles' },
    '@/components/analytics-ui': { Surface: 'Surface', SectionHeading: 'SectionHeading' },
    '@/components/settings-table': { SettingsTable: 'SettingsTable' },
    '@/api/custom/client': {
      CustomAIError: class extends Error {},
      generateCustomReport: (...args) => {
        assert.equal(providerConfig.provider, 'custom');
        requests.push(args);
        return generate(...args);
      },
    },
    '@/api/ollama/client': {
      OllamaError: FixtureOllamaError,
      generateOllamaReport: (...args) => {
        assert.equal(providerConfig.provider, 'ollama');
        requests.push(args);
        return generate(...args);
      },
    },
    '@/api/openrouter/client': {
      OpenRouterError: class extends Error {},
      generateOpenRouterReport: () => assert.fail('The selected provider is Ollama'),
    },
    '@/api/rybbit/client': { getOverview: loadOverview, getPreviousOverview: loadPreviousOverview, getTraffic: async () => [] },
    '@/api/rybbit/breakdown': { getBreakdown: async () => ({ items: [] }) },
    '@/storage/ai-report': { loadAiReportConfig: async () => providerConfig },
    '@/storage/ai-report-cache': { loadCachedAiReport: loadLegacy },
    '@/storage/ai-report-history': storage,
    '@/stores/language': { useLanguage: () => ({ language, text: (english, chinese) => language === 'zh-Hans' ? chinese : english }) },
    '@/stores/theme': { useTheme: () => ({ colors, scheme: 'light' }) },
    './report-markdown': { ReportMarkdown: ({ text }) => React.createElement('Text', null, text) },
  });
  const { AiReportCard } = load('src/features/overview/ai-report-card.tsx');
  let tree;
  await act(async () => {
    tree = create(React.createElement(AiReportCard, { connectionId, context: analytics, onOpenSettings() {} }), {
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

test('restores the report for the same analysis scope regardless of the Dashboard date', async t => {
  const first = await mountCard(t);
  assert.equal(first.requests.length, 0);
  await first.press('Generate report');
  assert.equal(first.requests.length, 1);
  assert.match(first.text(), /20 unique users/);
  assert.deepEqual((await first.savedReports()).map(report => report.text), [reports.previous]);
  await first.unmount();

  const restored = await mountCard(t, { storage: first.storage, analytics: { ...context, dateRange: { preset: 'today' } },
    loadOverview: () => assert.fail('Restoring a report must not fetch analytics') });
  assert.match(restored.text(), /20 unique users/);
  assert.equal(restored.requests.length, 0);

  for (const scope of [
    { siteId: 'different-site' },
    { serverUrl: 'https://another.example.test' },
    { timeZone: 'Asia/Hong_Kong' },
    { filters: [{ parameter: 'country', type: 'equals', value: ['HK'] }] },
  ]) {
    const other = await mountCard(t, { storage: first.storage, analytics: { ...context, ...scope } });
    assert.doesNotMatch(other.text(), /20 unique users/);
    assert.equal(other.requests.length, 0);
  }
  const newConnection = await mountCard(t, { storage: first.storage, connectionId: 'new-connection' });
  assert.doesNotMatch(newConnection.text(), /20 unique users/);
});

test('Custom generates reports using the configured model and shows the actual destination', async t => {
  const providerConfig = { ...config, provider: 'custom', baseUrl: 'https://provider.example.test/v1', model: 'custom-model' };
  const card = await mountCard(t, { providerConfig });
  await card.press('Generate report');
  assert.deepEqual(card.requests[0][0], providerConfig);
  const [saved] = await card.savedReports();
  assert.equal(saved.provider, 'custom');
  assert.equal(saved.modelId, 'custom-model');
  await act(async () => card.tree.root.findByProps({ testID: 'ai-report-model' }).props.onPress());
  assert.match(card.text(), /Custom · custom-model.*Aggregate analytics are sent to provider\.example\.test/);
});

test('generation rechecks the analytics calendar at midnight and uses seven complete days for the prompt and saved period', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-01T15:59:00Z') });
  const queries = [];
  const analytics = { ...context, timeZone: 'Asia/Hong_Kong', dateRange: { preset: 'today' },
    filters: [{ parameter: 'country', type: 'equals', value: ['HK'] }] };
  const card = await mountCard(t, {
    analytics,
    loadOverview: async (query, _signal, now) => { queries.push({ query, now }); return { pageviews: 105 }; },
    loadPreviousOverview: async (query, _signal, now) => { queries.push({ query, now }); return { pageviews: 70 }; },
  });
  assert.match(card.text(), /2026-11-24 – 2026-11-30/);
  assert.equal(queries.length, 0);

  const requestedAt = Date.parse('2026-12-01T16:01:00Z');
  t.mock.timers.setTime(requestedAt);
  await card.press('Generate report');
  const dateRange = { preset: 'custom', startDate: '2026-11-25', endDate: '2026-12-01' };
  assert.deepEqual(queries, Array.from({ length: 2 }, () => ({ query: { ...analytics, dateRange }, now: new Date(requestedAt) })));
  const prompt = JSON.parse(card.requests[0][1][1].content);
  assert.deepEqual(prompt.currentPeriod, { startDate: '2026-11-25', endDateInclusive: '2026-12-01' });
  assert.deepEqual(prompt.comparison.period, { startDate: '2026-11-18', endDateInclusive: '2026-11-24' });
  assert.deepEqual(prompt.comparison.metrics, { pageviews: 70 });
  assert.deepEqual(prompt.current, { pageviews: 105 });
  assert.equal(prompt.currentPeriodInProgress, false);
  assert.equal(prompt.filtered, true);
  const [saved] = await card.savedReports();
  assert.equal(saved.snapshotAtMs, requestedAt);
  assert.equal(saved.periodStartMs, Date.parse('2026-11-24T16:00:00Z'));
  assert.equal(saved.periodEndMs, Date.parse('2026-12-01T16:00:00Z'));
});

test('empty report analytics skip the provider and can be retried', async t => {
  let attempts = 0;
  const card = await mountCard(t, { loadOverview: async () => attempts++ === 0 ? {} : { pageviews: 0 } });
  await card.press('Generate report');
  assert.equal(card.requests.length, 0);
  assert.match(card.text(), /No analytics were recorded in the last 7 complete days/);
  await card.press('Try again');
  assert.equal(card.requests.length, 1);
});

test('regeneration shows the newest report and links to saved reports in an always-visible table', async t => {
  let attempts = 0;
  const card = await mountCard(t, { generate: async () => attempts++ === 0 ? reports.previous : reports.replacement });
  await card.press('Generate report');
  await card.press('Generate again');

  assert.equal(card.requests.length, 2);
  assert.match(card.text(), /20 visitors in total/);
  assert.doesNotMatch(card.text(), /20 unique users/);
  const saved = await card.savedReports();
  assert.deepEqual(saved.map(report => report.text), [reports.replacement, reports.previous]);
  const heading = card.tree.root.findAllByType('SectionHeading').find(node => node.props.title === 'Recent reports');
  assert.ok(heading);
  assert.equal(heading.props.onPress, undefined);
  const { rows, stackValues } = card.tree.root.findByType('SettingsTable').props;
  assert.equal(stackValues, true);
  assert.deepEqual(rows.map(row => row.href), saved.map(report => ({
    pathname: '/(tabs)/overview/reports/[reportId]', params: { reportId: String(report.id) },
  })));
  for (const row of rows) {
    assert.match(row.label, / – /);
    assert.doesNotMatch(row.label, /Custom Range/);
    assert.match(row.value, / · fixture-chat$/);
  }
});

test('a saved report ends above a divided action row and tapping the model opens an anchored modal', async t => {
  const card = await mountCard(t, { language: 'zh-Hans', generate: async () => reports.simplified });
  await card.press('生成报告');
  const root = card.tree.root;
  const footer = root.findByProps({ testID: 'ai-report-footer' });
  const [regenerate, model] = footer.findAllByType('Pressable');
  assert.ok(regenerate.parent.findAllByType('Pressable').includes(model));
  assert.equal(regenerate.parent.props.style.flexDirection, 'row');
  assert.equal(regenerate.findByType('Text').props.children, '重新生成');
  assert.equal(model.findByType('Text').props.children, 'fixture-chat');
  assert.equal(footer.props.style[1].borderTopWidth, 1);
  assert.ok(card.text().indexOf(reports.simplified) < card.text().indexOf('重新生成'));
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

test('the Chinese report is requested in Simplified Chinese and Traditional text is normalized before saving', async t => {
  const card = await mountCard(t, { language: 'zh-Hans', generate: async () => reports.traditional });
  await card.press('生成报告');
  assert.equal(card.requests.length, 1);
  const [, messages] = card.requests[0];
  assert.match(JSON.parse(messages[1].content).instruction, /简体中文/);
  assert.ok(card.text().includes(reports.simplified));
  assert.ok(!card.text().includes(reports.traditional));
  assert.deepEqual((await card.savedReports()).map(row => row.text), [reports.simplified]);
});

test('an Ollama reply in Chinese does not overwrite the current English report or add history', async t => {
  let attempts = 0;
  const card = await mountCard(t, { generate: async () => attempts++ === 0 ? reports.previous : reports.traditional });
  await card.press('Generate report');
  await card.press('Generate again');
  assert.equal(card.requests.length, 2);
  const [, messages] = card.requests[1];
  assert.match(JSON.parse(messages[1].content).instruction, /entire report in English/);
  assert.match(card.text(), /model replied in a different language/);
  assert.ok(card.text().includes(reports.previous));
  assert.ok(!card.text().includes(reports.traditional));
  assert.deepEqual((await card.savedReports()).map(row => row.text), [reports.previous]);
});

test('a report generated under the previous prompt remains in history without appearing as current', async t => {
  const first = await mountCard(t);
  await first.press('Generate report');
  const [row] = await first.savedReports();
  const previousStorage = createLoader()('src/storage/ai-report-history.web.ts');
  assert.equal(row.promptVersion, 5);
  const [previous] = await previousStorage.saveAiReport({ ...row, promptVersion: 4, text: reports.traditional });
  const reopened = await mountCard(t, { storage: previousStorage });
  assert.ok(!reopened.text().includes(reports.traditional));
  const [historyRow] = reopened.tree.root.findByType('SettingsTable').props.rows;
  assert.equal(historyRow.href.params.reportId, String(previous.id));
  assert.equal(reopened.requests.length, 0);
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
