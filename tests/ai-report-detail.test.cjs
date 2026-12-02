const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

const scope = { connectionId: 'connection', siteId: 'site' };
const entry = {
  ...scope, scopeHash: 'report-scope', rangePreset: 'custom', timeZone: 'UTC',
  periodStartMs: Date.parse('2026-11-25T00:00:00Z'), periodEndMs: Date.parse('2026-12-02T00:00:00Z'),
  snapshotAtMs: Date.parse('2026-12-02T10:00:00Z'), generatedAt: Date.parse('2026-12-02T10:00:01Z'),
  provider: 'ollama', modelId: 'fixture-chat', promptVersion: 3, text: '# Historical traffic',
};

async function mountReport(t, { reportId, listAiReportHistory }) {
  let session = { connectionId: scope.connectionId, site: { id: scope.siteId } };
  const { lightColors: colors } = createLoader()('src/constants/theme.ts');
  const load = createLoader({
    'expo-router': { useLocalSearchParams: () => ({ reportId }) },
    'react-native': { Text: 'Text', View: 'View', StyleSheet: { create: styles => styles } },
    '@/components/analytics-ui': { Surface: 'Surface' },
    '@/components/content-state': { EmptyState: 'EmptyState', ErrorState: 'ErrorState', LoadingState: 'LoadingState' },
    '@/components/screen': { Screen: 'Screen' },
    '@/storage/ai-report-history': { listAiReportHistory },
    '@/stores/session': { useSession: () => session },
    '@/stores/theme': { useTheme: () => ({ colors, scheme: 'light' }) },
    './report-markdown': { ReportMarkdown: 'ReportMarkdown' },
  });
  const Route = load('src/app/(tabs)/overview/reports/[reportId].tsx').default;
  let tree;
  await act(async () => { tree = create(React.createElement(Route)); });
  t.after(() => act(async () => tree.unmount()));
  return {
    tree,
    async updateScope({ connectionId, siteId }) {
      session = { connectionId, site: { id: siteId } };
      await act(async () => tree.update(React.createElement(Route)));
    },
  };
}

test('a report route shows only the requested report from the active connection and site', async t => {
  const storage = createLoader()('src/storage/ai-report-history.web.ts');
  const [selected] = await storage.saveAiReport(entry);
  await storage.saveAiReport({ ...entry, generatedAt: entry.generatedAt + 1, text: 'Different report' });
  const { tree, updateScope } = await mountReport(t, { reportId: String(selected.id), listAiReportHistory: storage.listAiReportHistory });

  assert.equal(tree.root.findByType('Screen').props.title, 'AI Report');
  assert.equal(tree.root.findByType('ReportMarkdown').props.text, entry.text);
  assert.match(JSON.stringify(tree.toJSON()), /fixture-chat/);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Different report|Custom Range/);

  await updateScope({ ...scope, siteId: 'another-site' });
  assert.match(tree.root.findByType('EmptyState').props.message, /no longer available/);
  assert.equal(tree.root.findAllByType('ReportMarkdown').length, 0);

  await updateScope({ ...scope, connectionId: 'another-connection' });
  assert.match(tree.root.findByType('EmptyState').props.message, /no longer available/);
  assert.equal(tree.root.findAllByType('ReportMarkdown').length, 0);
});

test('an invalid report ID shows unavailable without reading report history', async t => {
  const { tree } = await mountReport(t, { reportId: '1e3', listAiReportHistory: () => assert.fail('Unexpected history lookup') });
  assert.match(tree.root.findByType('EmptyState').props.message, /no longer available/);
});

test('a failed local history read can be retried', async t => {
  let attempts = 0;
  let resolve;
  const result = new Promise(callback => { resolve = callback; });
  const { tree } = await mountReport(t, { reportId: '1', listAiReportHistory: async requestedScope => {
    assert.deepEqual(requestedScope, scope);
    if (++attempts === 1) throw new Error('Storage unavailable');
    return result;
  } });
  await act(async () => tree.root.findByType('ErrorState').props.onRetry());
  assert.match(tree.root.findByType('LoadingState').props.message, /Loading report/);
  await act(async () => resolve([{ ...entry, id: 1 }]));
  assert.equal(tree.root.findByType('ReportMarkdown').props.text, entry.text);
  assert.equal(attempts, 2);
});
