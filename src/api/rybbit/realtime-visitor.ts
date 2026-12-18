import { buildAnalyticsContextQuery, isValidAnalyticsTimeZone, type AnalyticsFilter, type AnalyticsQueryContext } from './analytics-context';
import { getBreakdown } from './breakdown';
import { getAnalyticsConnection } from './client';
import { isValidCustomRange } from './date-range';
import { parseRealtimeSessions } from './realtime';
import { ConnectionError, request } from './request';
import { normalizeSessionTimestamp } from './session-timestamp';

export type RealtimeVisitorTarget = Pick<AnalyticsQueryContext, 'serverUrl' | 'siteId' | 'connectionId'> & {
  userId: string;
};

const textFields = [
  'user_id', 'identified_user_id', 'country', 'region', 'city', 'language', 'device_type', 'browser',
  'browser_version', 'operating_system', 'operating_system_version', 'timezone', 'ip',
  'first_referrer', 'first_channel', 'first_entry_page', 'first_utm_source', 'first_utm_medium', 'first_utm_campaign',
  'first_utm_content', 'first_utm_term',
] as const;
const numberFields = ['sessions', 'pageviews', 'events', 'duration', 'screen_width', 'screen_height'] as const;

export type RealtimeVisitor = Record<(typeof textFields)[number], string>
  & Record<(typeof numberFields)[number], number | null>
  & { first_seen: string | null; last_seen: string | null; traits: Record<string, unknown> | null };

export type RealtimeVisitorActivity = { date: string; sessions: number };
export type RealtimeVisitorRankingItem = { name: string; count: number; hostname?: string };
export type RealtimeVisitorJourney = { path: string[]; count: number; percentage: number };

export class RealtimeVisitorNotFoundError extends Error {
  constructor() {
    super('Visitor details are unavailable for this range.');
    this.name = 'RealtimeVisitorNotFoundError';
  }
}

function invalid() {
  return new Error('Unexpected visitor data from Rybbit.');
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}

function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw invalid();
  return value;
}

function parseVisitor(value: unknown): RealtimeVisitor {
  const data = object(object(value).data);
  if (!textFields.some(key => data[key] != null) && !numberFields.some(key => data[key] != null)) throw invalid();

  const result = {} as RealtimeVisitor;
  for (const field of textFields) {
    const value = data[field];
    if (value == null) result[field] = '';
    else if (typeof value === 'string') result[field] = value;
    // Rybbit converts numeric-looking query columns, including version and UTM strings.
    else if (field !== 'user_id' && field !== 'identified_user_id' && typeof value === 'number' && Number.isFinite(value)) {
      result[field] = String(value);
    } else throw invalid();
  }
  for (const field of numberFields) {
    const value = data[field];
    if (value != null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) throw invalid();
    result[field] = value == null ? null : field === 'duration' ? value : count(value);
  }
  for (const field of ['first_seen', 'last_seen'] as const) {
    const value = data[field];
    const timestamp = value == null || value === '' ? null : normalizeSessionTimestamp(value);
    result[field] = result.sessions === 0 ? null : timestamp;
  }
  result.traits = data.traits == null ? null : object(data.traits);
  return result;
}

function pathSegment(value: string) {
  if (!value || value === '.' || value === '..') throw new Error('Invalid visitor details identifier.');
  return encodeURIComponent(value);
}

function sitePath(target: RealtimeVisitorTarget) {
  return `/sites/${pathSegment(target.siteId)}`;
}

function visitorPath(target: RealtimeVisitorTarget) {
  return `${sitePath(target)}/users/${pathSegment(target.userId)}`;
}

function visitorAnalyticsContext(target: RealtimeVisitorTarget, context: AnalyticsQueryContext): AnalyticsQueryContext {
  pathSegment(target.siteId);
  if (!target.userId) throw new Error('Invalid visitor details identifier.');
  return {
    ...context,
    serverUrl: target.serverUrl,
    siteId: target.siteId,
    connectionId: target.connectionId,
    filters: [...context.filters, { parameter: 'user_id', value: [target.userId], type: 'equals' }],
  };
}

export async function getRealtimeVisitor(target: RealtimeVisitorTarget, context: AnalyticsQueryContext, signal: AbortSignal): Promise<RealtimeVisitor> {
  const config = await getAnalyticsConnection(target);
  const query = buildAnalyticsContextQuery(context);
  try {
    return parseVisitor(await request(config, `${visitorPath(target)}?${query}`, signal));
  } catch (error) {
    if (error instanceof ConnectionError && error.status === 404) throw new RealtimeVisitorNotFoundError();
    throw error;
  }
}

export const visitorSessionPageSize = 10;

export async function getRealtimeVisitorSessions(
  target: RealtimeVisitorTarget, context: AnalyticsQueryContext, page: number, signal: AbortSignal,
) {
  if (!target.userId.trim() || !Number.isSafeInteger(page) || page < 1) throw invalid();
  const config = await getAnalyticsConnection(target);
  const query = buildAnalyticsContextQuery(context);
  query.set('user_id', target.userId);
  query.set('page', String(page));
  query.set('limit', String(visitorSessionPageSize));
  const sessions = parseRealtimeSessions(await request(config, `${sitePath(target)}/sessions?${query}`, signal));
  // Older servers may ignore user_id. Never show another visitor's sessions.
  if (sessions.some(row => (row.identified_user_id || row.user_id) !== target.userId)) throw invalid();
  return sessions;
}

export async function getRealtimeVisitorActivity(target: RealtimeVisitorTarget, timeZone: string, signal: AbortSignal, filters: readonly AnalyticsFilter[] = []): Promise<RealtimeVisitorActivity[]> {
  if (!isValidAnalyticsTimeZone(timeZone)) throw new Error('Choose a valid analytics timezone.');
  const config = await getAnalyticsConnection(target);
  const query = new URLSearchParams({ user_id: target.userId, time_zone: timeZone });
  if (filters.length) query.set('filters', JSON.stringify(filters));
  const data = object(await request(config, `${sitePath(target)}/users/session-count?${query}`, signal)).data;
  if (!Array.isArray(data)) throw invalid();
  return data.map((value) => {
    const row = object(value);
    if (typeof row.date !== 'string' || !isValidCustomRange(row.date, row.date)) throw invalid();
    return { date: row.date, sessions: count(row.sessions) };
  });
}

export async function getRealtimeVisitorTopPages(target: RealtimeVisitorTarget, context: AnalyticsQueryContext, signal: AbortSignal): Promise<RealtimeVisitorRankingItem[]> {
  const result = await getBreakdown({ context: visitorAnalyticsContext(target, context), dimension: 'pathname' }, signal);
  return result.items.map(({ value, count, hostname }) => ({ name: value, count, ...(hostname ? { hostname } : {}) }));
}

export async function getRealtimeVisitorEvents(target: RealtimeVisitorTarget, context: AnalyticsQueryContext, signal: AbortSignal): Promise<RealtimeVisitorRankingItem[]> {
  const result = await getBreakdown({ context: visitorAnalyticsContext(target, context), dimension: 'event_name' }, signal);
  return result.items.map(({ value, count }) => ({ name: value, count }));
}

export async function getRealtimeVisitorJourneys(target: RealtimeVisitorTarget, context: AnalyticsQueryContext, steps: number, signal: AbortSignal): Promise<RealtimeVisitorJourney[]> {
  if (!Number.isInteger(steps) || steps < 2 || steps > 6) throw new Error('Choose between 2 and 6 journey steps.');
  const config = await getAnalyticsConnection(target);
  const query = buildAnalyticsContextQuery(visitorAnalyticsContext(target, context));
  query.set('steps', String(steps));
  query.set('limit', '50');
  const data = object(await request(config, `${sitePath(target)}/journeys?${query}`, signal)).journeys;
  if (!Array.isArray(data)) throw invalid();
  return data.map((value) => {
    const row = object(value);
    if (!Array.isArray(row.path) || row.path.length < 2 || row.path.length > steps ||
      !row.path.every((step: unknown) => typeof step === 'string') || typeof row.percentage !== 'number' ||
      !Number.isFinite(row.percentage) || row.percentage < 0 || row.percentage > 100) throw invalid();
    return { path: row.path, count: count(row.count), percentage: row.percentage };
  });
}

export async function identifyRealtimeVisitor(target: RealtimeVisitorTarget, identifiedId: string, signal: AbortSignal, traits?: Record<string, unknown>): Promise<void> {
  const userId = identifiedId.trim();
  if (!userId || userId.length > 255 || userId === target.userId || userId === '.' || userId === '..') {
    throw new Error('Enter a different user ID with 1 to 255 characters.');
  }
  const config = await getAnalyticsConnection(target);
  const body = { anonymous_id: target.userId, user_id: userId, traits };
  const result = await request(config, `${sitePath(target)}/users/identify`, signal, undefined, { method: 'POST', body });
  if (object(result).success !== true) throw invalid();
}

export async function deleteRealtimeVisitor(target: RealtimeVisitorTarget, signal: AbortSignal): Promise<void> {
  const config = await getAnalyticsConnection(target);
  const result = await request(config, visitorPath(target), signal, undefined, { method: 'DELETE' });
  if (object(result).success !== true) throw invalid();
}
