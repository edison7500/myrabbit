import { analyticsDayStart, buildAnalyticsQuery, buildPreviousAnalyticsQuery, type AnalyticsDateRange } from './date-range';

export type AnalyticsFilterType =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'regex'
  | 'not_regex'
  | 'is_null'
  | 'is_not_null'
  | 'greater_than'
  | 'less_than'
  | 'greater_than_or_equal'
  | 'less_than_or_equal';

export type AnalyticsFilterParameter =
  | 'browser'
  | 'operating_system'
  | 'language'
  | 'country'
  | 'region'
  | 'city'
  | 'device_type'
  | 'referrer'
  | 'hostname'
  | 'pathname'
  | 'page_title'
  | 'querystring'
  | 'event_name'
  | 'channel'
  | 'utm_source'
  | 'utm_medium'
  | 'utm_campaign'
  | 'utm_term'
  | 'utm_content'
  | 'entry_page'
  | 'exit_page'
  | 'dimensions'
  | 'browser_version'
  | 'operating_system_version'
  | 'user_id'
  | 'lat'
  | 'lon'
  | 'timezone'
  | 'tag'
  | `feature_flag:${string}`;

export type AnalyticsFilter = {
  parameter: AnalyticsFilterParameter;
  value: readonly (string | number)[];
  type: AnalyticsFilterType;
};

export type AnalyticsQueryContext = {
  connectionId?: string | null;
  serverUrl: string;
  siteId: string;
  dateRange: AnalyticsDateRange;
  timeZone: string;
  filters: readonly AnalyticsFilter[];
};

export type AnalyticsSnapshot = { requestedAt: number; period?: 'previous' | 'previous-elapsed-today' };

export function isValidAnalyticsTimeZone(timeZone: string) {
  if (!timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format();
    return true;
  } catch {
    return false;
  }
}

export function buildAnalyticsContextQuery(context: AnalyticsQueryContext, now = new Date()) {
  if (!isValidAnalyticsTimeZone(context.timeZone)) throw new Error('Choose a valid analytics timezone.');
  const query = buildAnalyticsQuery(context.dateRange, context.timeZone, now);
  if (context.filters.length) query.set('filters', JSON.stringify(context.filters));
  return query;
}

export function buildPreviousAnalyticsContextQuery(context: AnalyticsQueryContext, now = new Date()) {
  if (!isValidAnalyticsTimeZone(context.timeZone)) throw new Error('Choose a valid analytics timezone.');
  const query = buildPreviousAnalyticsQuery(context.dateRange, context.timeZone, now);
  if (query && context.filters.length) query.set('filters', JSON.stringify(context.filters));
  return query;
}

export function buildAnalyticsSnapshotQuery(context: AnalyticsQueryContext, { requestedAt, period }: AnalyticsSnapshot) {
  const now = new Date(requestedAt);
  const query = period ? buildPreviousAnalyticsContextQuery(context, now) : buildAnalyticsContextQuery(context, now);
  if (!query) throw new Error('This analytics range has no previous period.');

  const earliestMinute = query.get('past_minutes_start');
  const startDate = query.get('start_date');
  const endDate = query.get('end_date');
  const today = buildAnalyticsQuery({ preset: 'today' }, context.timeZone, now).get('start_date')!;
  let start: number;
  let end = requestedAt;
  if (period === 'previous-elapsed-today') {
    if (context.dateRange.preset !== 'today' || !startDate) throw new Error('This analytics range has no elapsed day comparison.');
    const todayStart = analyticsDayStart(today, context.timeZone);
    start = analyticsDayStart(startDate, context.timeZone);
    end = start + (requestedAt - todayStart);
    if (end > todayStart) throw new Error('The previous day is shorter than this elapsed period.');
  } else if (earliestMinute !== null) {
    start = requestedAt - Number(earliestMinute) * 60_000;
    end = requestedAt - Number(query.get('past_minutes_end')) * 60_000;
  } else if (startDate && endDate && endDate >= today) {
    start = analyticsDayStart(startDate, context.timeZone);
  } else return query;

  if (Math.floor(start / 1000) >= Math.floor(end / 1000)) throw new Error('This analytics period has not started yet.');
  for (const key of ['start_date', 'end_date', 'past_minutes_start', 'past_minutes_end']) query.delete(key);
  const wireTime = (instant: number) => new Date(instant).toISOString().slice(0, 19) + 'Z';
  query.set('start_datetime', wireTime(start));
  query.set('end_datetime', wireTime(end));
  return query;
}

export function analyticsQueryIdentity(
  context: AnalyticsQueryContext,
  resource: string,
  parameters: Readonly<Record<string, string | number>> = {},
) {
  const query = buildAnalyticsContextQuery(context);
  for (const [key, value] of Object.entries(parameters).sort(([left], [right]) => left.localeCompare(right))) {
    query.set(key, String(value));
  }
  const requestUrl = `${context.serverUrl}/api/sites/${encodeURIComponent(context.siteId)}/${resource}?${query}`;
  return context.connectionId ? `${requestUrl}#${context.connectionId}` : requestUrl;
}
