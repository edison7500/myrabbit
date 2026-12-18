const { afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const createLoader = require('./load-source.cjs');

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

const config = {
  baseUrl: 'https://analytics.test/prefix', apiKey: 'fixture-key', connectionId: 'active-connection',
};
const target = {
  serverUrl: config.baseUrl, siteId: 'site/1', userId: 'visitor+中?#/1', connectionId: config.connectionId,
};
const context = {
  ...target, dateRange: { preset: 'custom', startDate: '2026-11-30', endDate: '2026-12-06' },
  timeZone: 'Asia/Hong_Kong', filters: [{ parameter: 'browser', type: 'equals', value: ['Chrome'] }],
};
const fixture = createLoader({ '@/storage/connection': { loadConnection: async () => config } });
const visitor = fixture('src/api/rybbit/realtime-visitor.ts');
const signal = new AbortController().signal;

const reply = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('visitor date navigation uses the analytics day and cannot move into a future period', () => {
  const { shiftVisitorRange } = fixture('src/features/realtime/visitor-detail-presentation.ts');
  const now = new Date('2026-12-05T17:00:00Z');
  const timeZone = 'Asia/Hong_Kong';
  assert.deepEqual(shiftVisitorRange({ preset: 'today' }, timeZone, -1, now), { preset: 'yesterday' });
  assert.deepEqual(shiftVisitorRange({ preset: 'yesterday' }, timeZone, 1, now), { preset: 'today' });
  assert.equal(shiftVisitorRange({ preset: 'today' }, timeZone, 1, now), null);
  assert.deepEqual(shiftVisitorRange({ preset: 'last-7-days' }, timeZone, -1, now), {
    preset: 'custom', startDate: '2026-11-23', endDate: '2026-11-29',
  });
});

test('activity calendar clamps the four-month window at short month boundaries', () => {
  const { activityWeeks, relativeVisitTime, trackedPageUrl } = fixture('src/features/realtime/visitor-detail-presentation.ts');
  const weeks = activityWeeks('Asia/Hong_Kong', new Date('2026-07-30T17:00:00Z'));
  assert.equal(weeks[0].start, '2026-03-31');
  assert.equal(weeks[0].monday, '2026-03-30');
  assert.equal(weeks.at(-1).end, '2026-07-31');
  const now = Date.parse('2026-12-06T01:00:00Z');
  assert.equal(relativeVisitTime('2026-12-06T00:00:00Z', now, 'en'), '1 hour ago');
  assert.equal(relativeVisitTime('2026-12-06T00:59:55Z', now, 'zh-Hans'), '5 秒前');
  assert.equal(trackedPageUrl('/pricing?plan=pro', 'example.test'), 'https://example.test/pricing?plan=pro');
  assert.equal(trackedPageUrl('//outside.test/', 'example.test'), null);
  assert.equal(trackedPageUrl('/\\outside.test/', 'example.test'), null);
});

test('visitor profile sends the requested date and filters with an encoded site and visitor ID', async () => {
  global.fetch = async (input, options) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/prefix/api/sites/site%2F1/users/visitor%2B%E4%B8%AD%3F%23%2F1');
    assert.equal(url.searchParams.get('start_date'), '2026-11-30');
    assert.equal(url.searchParams.get('end_date'), '2026-12-06');
    assert.equal(url.searchParams.get('time_zone'), context.timeZone);
    assert.deepEqual(JSON.parse(url.searchParams.get('filters')), context.filters);
    assert.equal(options.headers.Authorization, 'Bearer fixture-key');
    assert.equal(options.credentials, 'omit');
    return reply({ data: {
      user_id: 'fingerprint', identified_user_id: 'account-id', sessions: 1, pageviews: 187, events: 362, duration: 10930,
      first_seen: '2026-12-06 03:00:00', last_seen: '2026-12-06T13:00:00+08:00', traits: { name: 'Visitor' },
    } });
  };
  const profile = await visitor.getRealtimeVisitor(target, context, signal);
  assert.equal(profile.identified_user_id, 'account-id');
  assert.equal(profile.first_seen, '2026-12-06T03:00:00.000Z');
  assert.equal(profile.last_seen, '2026-12-06T05:00:00.000Z');
  assert.equal(profile.duration, 10930);
  assert.deepEqual(profile.traits, { name: 'Visitor' });
  assert.equal(profile.ip, '');
  assert.equal(profile.screen_width, null);
});

test('visitor profile restores the text of dimensions that Rybbit sends as numbers', async () => {
  global.fetch = async () => reply({ data: {
    user_id: '000123', identified_user_id: '456', sessions: 1, pageviews: 2, events: 0,
    browser: 'Chrome', browser_version: 132, operating_system: 'Windows', operating_system_version: 10,
    first_utm_campaign: 120248430174, first_utm_source: '0012', traits: null,
  } });
  const profile = await visitor.getRealtimeVisitor(target, context, signal);
  assert.equal(profile.browser_version, '132');
  assert.equal(profile.operating_system_version, '10');
  assert.equal(profile.first_utm_campaign, '120248430174');
  assert.equal(profile.first_utm_source, '0012');
  assert.equal(profile.user_id, '000123');
  assert.equal(profile.identified_user_id, '456');
  assert.equal(profile.pageviews, 2);
});

test('visitor profile still rejects malformed dimensions and non-string visitor IDs', async () => {
  for (const fields of [{ browser_version: true }, { first_utm_campaign: [] }, { user_id: 123 }, { identified_user_id: 456 }]) {
    global.fetch = async () => reply({ data: { user_id: 'visitor', sessions: 1, ...fields } });
    await assert.rejects(visitor.getRealtimeVisitor(target, context, signal), /Unexpected visitor data/);
  }
});

test('empty visitor range does not display the server aggregate default timestamps', async () => {
  global.fetch = async () => reply({ data: { sessions: 0, first_seen: '1970-01-01 00:00:00' } });
  assert.equal((await visitor.getRealtimeVisitor(target, context, signal)).first_seen, null);
  global.fetch = async () => reply({ error: 'User not found' }, 404);
  await assert.rejects(visitor.getRealtimeVisitor(target, context, signal), visitor.RealtimeVisitorNotFoundError);
  global.fetch = async () => reply({ data: { sessions: -1 } });
  await assert.rejects(visitor.getRealtimeVisitor(target, context, signal), /Unexpected visitor data/);
});

test('secondary panels scope their results to the visitor and calendar retains filters without the selected date', async () => {
  const observed = [];
  global.fetch = async (input) => {
    const url = new URL(input);
    observed.push(url);
    if (url.pathname.endsWith('/session-count')) return reply({ data: [{ date: '2026-12-06', sessions: 1 }] });
    if (url.pathname.endsWith('/journeys')) return reply({ journeys: [{ path: ['/', '/pricing'], count: 1, percentage: 100 }] });
    const pages = url.searchParams.get('parameter') === 'pathname';
    const item = pages ? { value: '/', count: 1, pageviews: 187, hostname: 'example.test' } : { value: 'signup', count: 1 };
    return reply({ data: { data: [{ ...item, percentage: 100 }], totalCount: 1 } });
  };

  assert.deepEqual(await visitor.getRealtimeVisitorTopPages(target, context, signal), [{ name: '/', count: 1, hostname: 'example.test' }]);
  assert.deepEqual(await visitor.getRealtimeVisitorEvents(target, context, signal), [{ name: 'signup', count: 1 }]);
  assert.deepEqual(await visitor.getRealtimeVisitorJourneys(target, context, 3, signal), [{ path: ['/', '/pricing'], count: 1, percentage: 100 }]);
  assert.deepEqual(await visitor.getRealtimeVisitorActivity(target, context.timeZone, signal, context.filters), [{ date: '2026-12-06', sessions: 1 }]);
  const [pages, events, journeys, calendar] = observed;
  assert.equal(pages.pathname, '/prefix/api/sites/site%2F1/metric');
  assert.equal(pages.searchParams.get('parameter'), 'pathname');
  assert.equal(events.searchParams.get('parameter'), 'event_name');
  assert.equal(journeys.searchParams.get('steps'), '3');
  assert.equal(journeys.searchParams.get('limit'), '50');
  for (const scoped of [pages, events, journeys]) {
    assert.deepEqual(JSON.parse(scoped.searchParams.get('filters')), [...context.filters, { parameter: 'user_id', value: [target.userId], type: 'equals' }]);
    assert.equal(scoped.searchParams.get('start_date'), '2026-11-30');
  }
  assert.equal(calendar.searchParams.get('start_date'), null);
  assert.equal(calendar.searchParams.get('user_id'), target.userId);
  assert.deepEqual(JSON.parse(calendar.searchParams.get('filters')), context.filters);
});

test('visitor mutations use the official bearer-authenticated contract without cookies', async () => {
  const calls = [];
  global.fetch = async (url, options) => { calls.push({ url, options }); return reply({ success: true }); };
  await visitor.identifyRealtimeVisitor(target, ' account/12 ', signal, { name: 'Example' });
  await visitor.deleteRealtimeVisitor({ ...target, userId: 'account/12' }, signal);
  assert.deepEqual(calls.map(call => [call.options.method, call.url]), [
    ['POST', `${config.baseUrl}/api/sites/site%2F1/users/identify`],
    ['DELETE', `${config.baseUrl}/api/sites/site%2F1/users/account%2F12`],
  ]);
  assert.deepEqual(JSON.parse(calls[0].options.body), { anonymous_id: target.userId, user_id: 'account/12', traits: { name: 'Example' } });
  assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
  assert.equal(calls[1].options.body, undefined);
  for (const call of calls) {
    assert.equal(call.options.credentials, 'omit');
    assert.equal(call.options.headers.Authorization, 'Bearer fixture-key');
    assert.equal(call.options.redirect, 'error');
  }
});

test('visitor requests preserve auth and permission failures and reject stale, aborted or misdirected operations', async () => {
  global.fetch = async () => reply({}, 401);
  await assert.rejects(visitor.getRealtimeVisitor(target, context, signal), { code: 'unauthorized' });
  global.fetch = async () => reply({}, 403);
  await assert.rejects(visitor.deleteRealtimeVisitor(target, signal), { code: 'forbidden' });
  global.fetch = async () => assert.fail('invalid operation must not send a request');
  await assert.rejects(visitor.deleteRealtimeVisitor({ ...target, connectionId: 'stale' }, signal), /connection changed/);
  await assert.rejects(visitor.deleteRealtimeVisitor({ ...target, userId: '..' }, signal), /Invalid visitor details identifier/);
  await assert.rejects(visitor.identifyRealtimeVisitor(target, target.userId, signal), /different user ID/);
  const cancelled = new AbortController();
  cancelled.abort();
  await assert.rejects(visitor.deleteRealtimeVisitor(target, cancelled.signal), { name: 'AbortError' });
});

const sessionApi = fixture('src/api/rybbit/realtime.ts');
const session = {
  session_id: 'sess/1?#', user_id: 'device', identified_user_id: target.userId,
  session_start: '2026-12-06 03:00:00', session_end: '2026-12-06 03:04:00',
  events: 3, pageviews: 7, browser_version: 123, screen_width: 1440,
};

test('visitor sessions query the selected identity, dates, timezone, filters and page independently of Realtime', async () => {
  global.fetch = async (input, options) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/prefix/api/sites/site%2F1/sessions');
    assert.equal(url.searchParams.get('user_id'), target.userId);
    assert.equal(url.searchParams.get('start_date'), '2026-11-30');
    assert.equal(url.searchParams.get('end_date'), '2026-12-06');
    assert.equal(url.searchParams.get('time_zone'), context.timeZone);
    assert.deepEqual(JSON.parse(url.searchParams.get('filters')), context.filters);
    assert.equal(url.searchParams.get('page'), '2');
    assert.equal(url.searchParams.get('limit'), '10');
    assert.equal(url.searchParams.has('past_minutes_start'), false);
    assert.equal(options.headers.Authorization, 'Bearer fixture-key');
    assert.equal(options.credentials, 'omit');
    return reply({ data: [{ ...session, button_clicks: 4, copies: 1, form_submits: 2, input_changes: 5, errors: 1 }] });
  };
  const [row] = await visitor.getRealtimeVisitorSessions(target, context, 2, signal);
  assert.equal(row.events, 15);
  assert.equal(row.session_id, session.session_id);
  global.fetch = async () => reply({ data: [{ ...session, identified_user_id: '' }] });
  await assert.rejects(visitor.getRealtimeVisitorSessions(target, context, 1, signal), /Unexpected visitor/);
  const anonymous = { ...target, userId: 'device' };
  assert.equal((await visitor.getRealtimeVisitorSessions(anonymous, context, 1, signal)).length, 1);
  global.fetch = async () => reply({ data: [] });
  assert.deepEqual(await visitor.getRealtimeVisitorSessions(target, context, 1, signal), []);
});

test('session details request one encoded session and page through events with UTC timestamps', async () => {
  global.fetch = async (input, options) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/prefix/api/sites/site%2F1/sessions/sess%2F1%3F%23');
    assert.deepEqual(Object.fromEntries(url.searchParams), { limit: '20', offset: '20' });
    assert.equal(options.headers.Authorization, 'Bearer fixture-key');
    assert.equal(options.credentials, 'omit');
    return reply({ data: { session, events: [
      { type: 'pageview', timestamp: '2026-12-06 03:00:00.123', pathname: '/', page_title: 'Home' },
      { type: 'custom_event', timestamp: '2026-12-06T11:04:00+08:00', event_name: 'signup' },
    ], pagination: { offset: 20, limit: 20, total: 22, hasMore: false } } });
  };
  const details = await sessionApi.getSessionDetails(target, session.session_id, 2, signal);
  assert.equal(details.session.browser_version, '123');
  assert.equal(details.session.screen_width, 1440);
  assert.equal(details.session.events, 3);
  assert.equal(details.total, 22);
  assert.equal(details.hasMore, false);
  assert.equal(details.events[0].timestamp, '2026-12-06T03:00:00.123Z');
  assert.equal(details.events[0].title, 'Home');
  assert.equal(details.events[1].timestamp, '2026-12-06T03:04:00.000Z');
  assert.equal(details.events[1].name, 'signup');
});

test('session details reject mismatches and malformed data and distinguish missing sessions from permission errors', async () => {
  const read = () => sessionApi.getSessionDetails(target, session.session_id, 1, signal);
  for (const fields of [
    { session: { ...session, session_id: 'another' } }, { events: null },
    { events: [{ type: 'pageview', timestamp: 'invalid' }] },
    { events: [{ type: 'pageview', timestamp: session.session_start, pathname: {} }] },
    { pagination: { total: -1 } }, { pagination: { hasMore: 'true' } }, { pagination: { offset: 20 } },
  ]) {
    global.fetch = async () => reply({ data: { session, events: [], ...fields } });
    await assert.rejects(read(), /Unexpected session/);
  }
  global.fetch = async () => reply({ data: { session, events: [] } });
  assert.equal((await read()).hasMore, false);
  global.fetch = async () => reply({}, 404);
  assert.equal(await read(), null);
  global.fetch = async () => reply({}, 403);
  await assert.rejects(read(), { code: 'forbidden' });
  global.fetch = async () => assert.fail('invalid request must not reach the server');
  await assert.rejects(sessionApi.getSessionDetails(target, '..', 1, signal), /Unexpected session/);
  await assert.rejects(sessionApi.getSessionDetails(target, 's', 1, AbortSignal.abort()), { name: 'AbortError' });
  await assert.rejects(visitor.getRealtimeVisitorSessions({ ...target, userId: '' }, context, 1, signal));
});
