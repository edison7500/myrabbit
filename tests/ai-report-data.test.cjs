const assert = require('node:assert/strict');
const test = require('node:test');
const createLoader = require('./load-source.cjs');

const load = createLoader({ '@/storage/connection': {} });
const { buildAiReportMessages, AI_REPORT_PROMPT_VERSION } = load('src/features/overview/ai-report-data.ts');
const { buildAnalyticsSnapshotQuery } = load('src/api/rybbit/analytics-context.ts');
const requestedAt = Date.parse('2026-11-27T17:30:00Z');

function reportInput(overrides = {}) {
  return {
    overview: { users: 30, sessions: 20, pageviews: 50 },
    previousOverview: { users: 24, sessions: 12 },
    dateRange: { preset: 'yesterday' },
    timeZone: 'Asia/Hong_Kong',
    requestedAt,
    filtered: false,
    ...overrides,
  };
}

function payload(overrides) {
  const messages = buildAiReportMessages(reportInput(overrides));
  assert.deepEqual(messages.map(({ role }) => role), ['system', 'user']);
  return JSON.parse(messages[1].content);
}

test('AI reports serialize only the six finite aggregate metrics and non-identifying context', () => {
  const privateValue = 'private.example';
  const body = payload({
    siteId: privateValue,
    filters: [{ parameter: 'referrer', value: [privateValue] }],
    filtered: true,
    language: 'zh-Hant',
    overview: {
      users: 0, sessions: 20, pageviews: 40, pages_per_session: 2, bounce_rate: 30, session_duration: 65,
      domain: privateValue, sessionsByReferrer: { [privateValue]: 19 },
    },
    previousOverview: {
      users: 10, sessions: 0, pageviews: Infinity, pages_per_session: 2, bounce_rate: 40, session_duration: NaN,
      apiKey: privateValue,
    },
  });

  assert.equal(body.language, 'zh-Hant');
  assert.equal(body.timeZone, 'Asia/Hong_Kong');
  assert.equal(body.filtered, true);
  assert.deepEqual(body.current, {
    users: 0, sessions: 20, pageviews: 40, pages_per_session: 2, bounce_rate: 30, session_duration: 65,
  });
  assert.deepEqual(body.comparison.metrics, { users: 10, sessions: 0, pages_per_session: 2, bounce_rate: 40 });
  assert.deepEqual(body.comparison.absoluteChange, { users: -10, sessions: 20, pages_per_session: 0 });
  assert.deepEqual(body.comparison.relativePercentChange, { users: -100, pages_per_session: 0 });
  assert.equal(body.comparison.bounceRatePercentagePointChange, -10);
  assert.ok(!JSON.stringify(body).includes(privateValue));
});

test('AI reports use the analytics timezone and request time for calendar selections', () => {
  const body = payload();
  assert.equal(AI_REPORT_PROMPT_VERSION, 2);
  assert.equal(body.language, 'en');
  assert.equal(body.dataAsOf, '2026-11-27T17:30:00.000Z');
  assert.equal(body.currentPeriodInProgress, false);
  assert.deepEqual(body.currentPeriod, { startDate: '2026-11-27', endDateInclusive: '2026-11-27' });
  assert.deepEqual(body.comparison.period, { startDate: '2026-11-26', endDateInclusive: '2026-11-26' });
  assert.deepEqual(body.comparison.relativePercentChange, { users: 25, sessions: 66.67 });
});

test('AI reports omit misleading comparisons for calendar selections that include an unfinished day', () => {
  const body = payload({ dateRange: { preset: 'this-month' } });
  assert.equal(body.currentPeriodInProgress, true);
  assert.deepEqual(body.currentPeriod, { startDate: '2026-11-01', endDateInclusive: '2026-11-30' });
  assert.deepEqual(body.comparison, { period: { startDate: '2026-10-02', endDateInclusive: '2026-10-31' } });

  const custom = payload({ dateRange: { preset: 'custom', startDate: '2026-11-26', endDate: '2026-11-28' } });
  assert.equal(custom.currentPeriodInProgress, true);
  assert.equal(custom.comparison.metrics, undefined);

  const lastWeekInUtc = payload({ timeZone: 'UTC', dateRange: { preset: 'last-7-days' } });
  assert.equal(lastWeekInUtc.currentPeriodInProgress, true);
  assert.equal(lastWeekInUtc.currentPeriod.endDateInclusive, '2026-11-27');
});

test('AI reports compare equal rolling windows, with boundaries anchored to the dashboard request', () => {
  const body = payload({ dateRange: { preset: 'last-30-minutes' } });
  assert.equal(body.currentPeriodInProgress, false);
  assert.deepEqual(body.currentPeriod, {
    approximateStart: '2026-11-27T17:00:00.000Z', approximateEnd: '2026-11-27T17:30:00.000Z',
  });
  assert.deepEqual(body.comparison.period, {
    approximateStart: '2026-11-27T16:30:00.000Z', approximateEnd: '2026-11-27T17:00:00.000Z',
  });
  assert.equal(body.comparison.relativePercentChange.users, 25);
});

test('AI reports preserve unavailable values and the absence of all-time comparisons', () => {
  const allTime = payload({ dateRange: { preset: 'all-time' }, overview: { users: 0, sessions: Infinity } });
  assert.deepEqual(allTime.currentPeriod, { allTime: true });
  assert.deepEqual(allTime.current, { users: 0 });
  assert.equal(allTime.comparison, null);
  assert.deepEqual(payload({ previousOverview: null }).comparison, {
    period: { startDate: '2026-11-26', endDateInclusive: '2026-11-26' },
  });
});

const privateReferrer = 'https://private-referrer.example/form?token=redacted';
const analyticsContext = {
  serverUrl: 'https://analytics.example.test',
  siteId: 'private-site',
  dateRange: { preset: 'yesterday' },
  timeZone: 'Asia/Hong_Kong',
  filters: [{ parameter: 'pathname', type: 'equals', value: ['/private-path'] }],
};

function fixtureEvidence(respond) {
  const calls = [];
  const data = createLoader({
    '@/storage/connection': { loadConnection: async () => ({ baseUrl: analyticsContext.serverUrl, apiKey: 'fixture-key' }) },
    './request': { request: async (_connection, path, signal) => {
      const { pathname, searchParams } = new URL(path, analyticsContext.serverUrl);
      calls.push({ pathname, searchParams, signal });
      return respond(pathname, searchParams, signal);
    } },
  })('src/features/overview/ai-report-data.ts');
  return { ...data, calls };
}

function breakdown(items) {
  return { data: { data: items, totalCount: items.length } };
}

test('supplemental evidence uses the same range, timezone and filters and strips referrer labels', async () => {
  const data = fixtureEvidence((path, query) => {
    if (path.endsWith('/time-series')) return { data: [
      { time: '2026-11-27 00:00:00', users: 5, pageviews: 10 },
      { time: '2026-11-27T02:00:00Z', users: 8, pageviews: 30 },
    ] };
    if (query.get('start_date') === '2026-11-27') return breakdown([{ value: privateReferrer, count: 15, percentage: 75 }]);
    return breakdown([
      { value: 'another-private-referrer.example', count: 6, percentage: 60 },
      { value: privateReferrer, count: 4, percentage: 40 },
    ]);
  });
  const evidence = await data.loadAiReportEvidence(analyticsContext, reportInput(), new AbortController().signal);
  assert.deepEqual(evidence, {
    peakPageviews: { bucket: 'hour', startLocal: '2026-11-27 10:00', pageviews: 30, totalChartedPageviews: 40, sharePercent: 75 },
    leadingReferrer: {
      current: { sessions: 15, sharePercent: 75 }, previous: { sessions: 4, sharePercent: 40 }, changePercentagePoints: 35,
    },
  });
  assert.equal(data.calls.length, 3);
  for (const { pathname, searchParams } of data.calls) {
    assert.ok(pathname.startsWith('/sites/private-site/'));
    assert.equal(searchParams.get('time_zone'), analyticsContext.timeZone);
    assert.deepEqual(JSON.parse(searchParams.get('filters')), analyticsContext.filters);
  }
  assert.deepEqual(data.calls.map(call => call.searchParams.get('start_date')).sort(), ['2026-11-26', '2026-11-27', '2026-11-27']);
  const messages = data.buildAiReportMessages({ ...reportInput({ filtered: true }), evidence });
  const sent = JSON.stringify(messages);
  for (const privateValue of [privateReferrer, 'another-private-referrer', 'private-site', '/private-path', 'fixture-key']) {
    assert.ok(!sent.includes(privateValue));
  }
  assert.deepEqual(JSON.parse(messages[1].content).evidence, evidence);
});

test('partial calendar and rolling evidence uses absolute bounds at the dashboard snapshot', () => {
  const today = { ...analyticsContext, dateRange: { preset: 'today' }, timeZone: 'America/New_York' };
  const partial = buildAnalyticsSnapshotQuery(today, { requestedAt: Date.parse('2026-11-01T22:42:15.527Z') });
  // The range begins in daylight time and ends after the switch to standard time.
  assert.equal(partial.get('start_datetime'), '2026-11-01T04:00:00Z');
  assert.equal(partial.get('end_datetime'), '2026-11-01T22:42:15Z');
  assert.equal(partial.has('start_date'), false);

  const rolling = { ...analyticsContext, dateRange: { preset: 'last-30-minutes' } };
  const current = buildAnalyticsSnapshotQuery(rolling, { requestedAt });
  const previous = buildAnalyticsSnapshotQuery(rolling, { requestedAt, period: 'previous' });
  assert.equal(current.get('start_datetime'), '2026-11-27T17:00:00Z');
  assert.equal(current.get('end_datetime'), '2026-11-27T17:30:00Z');
  assert.equal(current.has('past_minutes_start'), false);
  assert.equal(previous.get('start_datetime'), '2026-11-27T16:30:00Z');
  assert.equal(previous.get('end_datetime'), '2026-11-27T17:00:00Z');
});

test('Today compares additive pageviews over the same elapsed part of yesterday', async () => {
  const today = { ...analyticsContext, dateRange: { preset: 'today' } };
  const input = reportInput({ dateRange: today.dateRange });
  const data = fixtureEvidence((path, query) => {
    if (path.endsWith('/metric')) return breakdown([]);
    if (query.get('start_datetime') === '2026-11-27T16:00:00Z') {
      return { data: [{ time: '2026-11-28 00:00:00', users: 8, pageviews: 20 }] };
    }
    return { data: [{ time: '2026-11-27 00:00:00', users: 2, pageviews: 10 }] };
  });
  const evidence = await data.loadAiReportEvidence(today, input, new AbortController().signal);
  assert.deepEqual(evidence, {
    sameElapsedYesterday: { currentPageviews: 20, previousPageviews: 10, changePageviews: 10, changePercent: 100 },
  });
  assert.deepEqual(data.calls.filter(call => call.pathname.endsWith('/time-series')).map(call => [
    call.searchParams.get('start_datetime'), call.searchParams.get('end_datetime'),
  ]), [
    ['2026-11-27T16:00:00Z', '2026-11-27T17:30:00Z'],
    ['2026-11-26T16:00:00Z', '2026-11-26T17:30:00Z'],
  ]);
  const [system, user] = data.buildAiReportMessages({ ...input, evidence });
  assert.match(system.content, /“Main finding”, “Evidence”, and optional “Next check”/);
  assert.equal(JSON.parse(user.content).comparison.metrics, undefined);
  assert.deepEqual(JSON.parse(user.content).evidence, evidence);
});

test('Today omits an elapsed comparison when the previous day is shorter', () => {
  const today = { ...analyticsContext, dateRange: { preset: 'today' }, timeZone: 'America/New_York' };
  assert.throws(() => buildAnalyticsSnapshotQuery(today, {
    requestedAt: Date.parse('2026-03-10T03:30:00Z'), period: 'previous-elapsed-today',
  }), /shorter/);
});

test('an optional request failure or rank miss leaves only available observations', async () => {
  const data = fixtureEvidence((path, query) => {
    if (path.endsWith('/time-series')) throw new Error('Unsupported time-series');
    return breakdown([{
      value: query.get('start_date') === '2026-11-27' ? privateReferrer : 'another-private-referrer.example',
      count: 10, percentage: 50,
    }]);
  });
  const evidence = await data.loadAiReportEvidence(analyticsContext, reportInput(), new AbortController().signal);
  assert.equal(evidence.peakPageviews, undefined);
  assert.deepEqual(evidence.leadingReferrer, { current: { sessions: 10, sharePercent: 50 } });
});

test('a partial calendar range skips referrer comparison and cancellation propagates to all evidence requests', async () => {
  let release;
  const fixtures = new Promise(resolve => { release = resolve; });
  const data = fixtureEvidence(async (_path, _query, signal) => {
    await fixtures;
    assert.equal(signal.aborted, true);
    throw new Error('Cancelled');
  });
  const controller = new AbortController();
  const input = reportInput({ dateRange: { preset: 'this-week' } });
  const pending = data.loadAiReportEvidence({ ...analyticsContext, dateRange: input.dateRange }, input, controller.signal);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(data.calls.length, 2);
  assert.ok(data.calls.every(call => !call.signal.aborted));
  controller.abort();
  release();
  assert.equal(await pending, undefined);
  assert.ok(data.calls.every(call => call.signal.aborted));
});
