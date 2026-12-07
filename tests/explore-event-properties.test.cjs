const { test } = require('node:test');
const assert = require('node:assert/strict');
const createLoader = require('./load-source.cjs');

const context = {
  connectionId: 'fixture-connection',
  serverUrl: 'https://example.test/rybbit',
  siteId: 'site/1',
  dateRange: { preset: 'custom', startDate: '2026-10-11', endDate: '2026-10-12' },
  timeZone: 'Asia/Hong_Kong',
  filters: [{ parameter: 'browser', type: 'equals', value: ['Safari'] }],
};
const api = createLoader({
  '@/storage/connection': {
    loadConnection: async () => ({ connectionId: context.connectionId, baseUrl: context.serverUrl, apiKey: 'fixture-key' }),
  },
})('src/api/rybbit/explore-charts.ts');

test('event properties use the active analytics context and preserve the server breakdown', async t => {
  const eventName = 'launch / 订阅?promo&variant=2';
  const data = [
    { propertyKey: 7, propertyValue: 4.5, count: 9 },
    { propertyKey: 'asset', propertyValue: '001', count: 5 },
    { propertyKey: 'asset', propertyValue: '', count: 2 },
    { propertyKey: 'asset', propertyValue: '120248430174340693', count: 1 },
  ];
  const fetch = t.mock.method(global, 'fetch', async () => new Response(JSON.stringify({ data })));
  assert.deepEqual(await api.getEventProperties(context, eventName, new AbortController().signal), [
    { propertyKey: '7', propertyValue: '4.5', count: 9 },
    ...data.slice(1),
  ]);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  const request = new URL(url);
  assert.equal(request.origin, 'https://example.test');
  assert.equal(request.pathname, '/rybbit/api/sites/site%2F1/events/properties');
  assert.deepEqual(Object.fromEntries(request.searchParams), {
    event_name: eventName,
    start_date: '2026-10-11',
    end_date: '2026-10-12',
    time_zone: context.timeZone,
    filters: JSON.stringify(context.filters),
  });
  assert.equal(options.headers.Authorization, 'Bearer fixture-key');
  assert.equal(options.credentials, 'omit');
});

test('event properties distinguish empty results, malformed responses, and forbidden requests', async t => {
  let status = 200;
  let payload = { data: [] };
  t.mock.method(global, 'fetch', async () => new Response(JSON.stringify(payload), { status }));
  const load = () => api.getEventProperties(context, 'launch', new AbortController().signal);
  assert.deepEqual(await load(), []);

  for (const invalid of [
    { data: {} },
    { data: [{ propertyKey: 'asset', count: 4 }] },
    { data: [{ propertyKey: null, propertyValue: 'first', count: 4 }] },
    { data: [{ propertyKey: 'asset', propertyValue: 'first', count: -1 }] },
    { data: [{ propertyKey: 'asset', propertyValue: 'first', count: '1' }] },
  ]) {
    payload = invalid;
    await assert.rejects(load, /Unexpected event properties response from Rybbit/);
  }
  status = 403;
  await assert.rejects(load, { code: 'forbidden' });
});
