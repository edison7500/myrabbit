const assert = require('node:assert/strict');
const { test } = require('node:test');
const createLoader = require('./load-source.cjs');

const context = {
  serverUrl: 'https://rybbit.example.test/prefix', connectionId: 'test-connection', siteId: 'site/test',
  dateRange: { preset: 'custom', startDate: '2026-12-01', endDate: '2026-12-06' }, timeZone: 'Asia/Hong_Kong',
  filters: [{ parameter: 'country', type: 'equals', value: ['HK'] }],
};

const { getTechnologyDetails } = createLoader({
  '@/storage/connection': {
    loadConnection: async () => ({ baseUrl: context.serverUrl, connectionId: context.connectionId, apiKey: 'test-key' }),
  },
})('src/api/rybbit/technology-details.ts');

function rowsResponse(data, totalCount = data.length) {
  return new Response(JSON.stringify({ data: { data, totalCount } }));
}

test('browser versions add the raw parent to the current Rybbit site, range, and filters', async t => {
  const activeBrowser = { parameter: 'browser', type: 'equals', value: ['Chrome', 'Mobile Chrome'] };
  const scopedContext = { ...context, filters: [...context.filters, activeBrowser] };
  const parent = 'Mobile Chrome';
  const versions = [{ value: 'Mobile Chrome 147.0', count: 25, percentage: 98.5 }];
  const fetchMock = t.mock.method(global, 'fetch', async (path, options) => {
    const url = new URL(path);
    assert.equal(url.origin, 'https://rybbit.example.test');
    assert.equal(url.pathname, '/prefix/api/sites/site%2Ftest/metric');
    assert.equal(url.searchParams.get('parameter'), 'browser_version');
    assert.equal(url.searchParams.get('limit'), '10');
    assert.equal(url.searchParams.get('page'), '1');
    assert.equal(url.searchParams.get('time_zone'), 'Asia/Hong_Kong');
    assert.equal(url.searchParams.get('start_date'), '2026-12-01');
    assert.equal(url.searchParams.get('end_date'), '2026-12-06');
    assert.deepEqual(JSON.parse(url.searchParams.get('filters')), [
      ...scopedContext.filters, { parameter: 'browser', type: 'equals', value: [parent] },
    ]);
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    assert.equal(options.credentials, 'omit');
    return rowsResponse(versions, 20);
  });

  assert.deepEqual(await getTechnologyDetails(scopedContext, 'browser', parent, new AbortController().signal), versions);
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.equal(scopedContext.filters.length, 2);
});

test('operating system versions reuse an identical filter and keep the server labels and counts', async t => {
  const selected = { parameter: 'operating_system', type: 'equals', value: ['Windows'] };
  const scopedContext = { ...context, filters: [...context.filters, selected] };
  t.mock.method(global, 'fetch', async path => {
    const query = new URL(path).searchParams;
    assert.equal(query.get('parameter'), 'operating_system_version');
    assert.deepEqual(JSON.parse(query.get('filters')), scopedContext.filters);
    return rowsResponse([{ value: 'Windows 10/11', count: 951, percentage: 100, bounce_rate: null, pageviews_percentage: null }]);
  });

  assert.deepEqual(await getTechnologyDetails(scopedContext, 'operating_system', 'Windows', new AbortController().signal), [
    { value: 'Windows 10/11', count: 951, percentage: 100 },
  ]);
});

test('valid empty version responses remain distinct from malformed data and server errors', async t => {
  let response;
  t.mock.method(global, 'fetch', async () => response);
  const getLinuxVersions = () => getTechnologyDetails(context, 'operating_system', 'Linux', new AbortController().signal);

  const serverVersion = { value: 'Linux ', count: 0, percentage: 0 };
  response = rowsResponse([serverVersion]);
  assert.deepEqual(await getLinuxVersions(), [serverVersion]);
  response = rowsResponse([]);
  assert.deepEqual(await getLinuxVersions(), []);
  response = rowsResponse([{ value: 'Linux', count: '2', percentage: 100 }]);
  await assert.rejects(getLinuxVersions(), /Unexpected breakdown count/);
  response = new Response(null, { status: 400 });
  await assert.rejects(getLinuxVersions(), { name: 'ConnectionError', code: 'unexpected', status: 400 });
});

test('technology version requests forward cancellation to the network', async t => {
  let requestStarted;
  const started = new Promise(resolve => { requestStarted = resolve; });
  t.mock.method(global, 'fetch', async (_path, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    requestStarted(signal);
  }));

  const controller = new AbortController();
  const result = getTechnologyDetails(context, 'browser', 'Chrome', controller.signal);
  const signal = await started;
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
  assert.equal(signal.aborted, true);
});
