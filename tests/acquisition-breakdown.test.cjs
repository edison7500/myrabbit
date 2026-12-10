const assert = require('node:assert/strict');
const { test } = require('node:test');
const createLoader = require('./load-source.cjs');

const context = {
  connectionId: 'acquisition-test', serverUrl: 'https://rybbit.example.test/analytics', siteId: 'test/site',
  dateRange: { preset: 'custom', startDate: '2026-12-01', endDate: '2026-12-07' }, timeZone: 'Asia/Hong_Kong',
  filters: [{ parameter: 'browser', type: 'equals', value: ['Chrome'] }],
};
const { acquisitionDimensions, getBreakdown } = createLoader({
  '@/storage/connection': {
    loadConnection: async () => ({ baseUrl: context.serverUrl, connectionId: context.connectionId, apiKey: 'test-key' }),
  },
})('src/api/rybbit/breakdown.ts');

function metricResponse(items, totalCount = items.length) {
  return new Response(JSON.stringify({ data: { data: items, totalCount } }));
}

test('acquisition dimensions request the selected Rybbit metric and retain its session counts and pagination', async t => {
  const items = [{ value: 'Organic Search', count: 7, percentage: 23.33, pageviews: 25 }];
  const dimensions = ['referrer', 'channel', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  const requests = [];
  assert.deepEqual(acquisitionDimensions, dimensions);
  t.mock.method(global, 'fetch', async (path, options) => {
    const url = new URL(path);
    requests.push(url.searchParams.get('parameter'));
    assert.equal(url.origin, 'https://rybbit.example.test');
    assert.equal(url.pathname, '/analytics/api/sites/test%2Fsite/metric');
    assert.equal(url.searchParams.get('page'), '1');
    assert.equal(url.searchParams.get('limit'), '1');
    assert.equal(url.searchParams.get('start_date'), '2026-12-01');
    assert.equal(url.searchParams.get('end_date'), '2026-12-07');
    assert.equal(url.searchParams.get('time_zone'), 'Asia/Hong_Kong');
    assert.deepEqual(JSON.parse(url.searchParams.get('filters')), context.filters);
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    assert.equal(options.credentials, 'omit');
    return metricResponse(items, 3);
  });

  for (const dimension of dimensions) {
    const page = await getBreakdown({ context, dimension, limit: 1 }, new AbortController().signal);
    assert.deepEqual(page, { items, totalCount: 3, page: 1, limit: 1, nextPage: 2 });
  }
  assert.deepEqual(requests, dimensions);
});

test('UTM values reverse Rybbit numeric coercion and preserve padded or long text IDs', async t => {
  const request = dimension => getBreakdown({ context, dimension }, new AbortController().signal);
  const item = value => ({ value, count: 4, percentage: 25 });
  const padded = '00042';
  const long = '120248430174340693';
  const fetchMock = t.mock.method(global, 'fetch', async () => metricResponse([item(42), item(0), item(padded), item(long)]));

  assert.deepEqual((await request('utm_campaign')).items.map(row => row.value), ['42', '0', padded, long]);
  await assert.rejects(request('channel'), /Unexpected breakdown value/);
  fetchMock.mock.mockImplementation(async () => metricResponse([item(true)]));
  await assert.rejects(request('utm_term'), /Unexpected breakdown value/);
  fetchMock.mock.mockImplementation(async () => new Response('{"data":{"data":[{"value":1e400,"count":4,"percentage":25}],"totalCount":1}}'));
  await assert.rejects(request('utm_content'), /Unexpected breakdown value/);
});
