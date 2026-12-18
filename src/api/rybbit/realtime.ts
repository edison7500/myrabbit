import { getAnalyticsConnection } from './client';
import { ConnectionError, request } from './request';
import { normalizeSessionTimestamp } from './session-timestamp';

export type RealtimeSession = {
  session_id: string; user_id: string; identified_user_id: string;
  country: string; city: string; region: string; browser: string; operating_system: string;
  device_type: string; referrer: string; entry_page: string; exit_page: string;
  pageviews: number | null; events: number | null; session_duration: number | null;
  session_start: string; session_end: string;
  channel?: string; language?: string; browser_version?: string; operating_system_version?: string;
  screen_width?: number | null; screen_height?: number | null;
};
const textFields = ['user_id', 'identified_user_id', 'country', 'city', 'region', 'browser',
  'operating_system', 'device_type', 'referrer', 'entry_page', 'exit_page'] as const;
const numberFields = ['pageviews', 'events', 'session_duration'] as const;
const invalid = () => new Error('Unexpected session data. Check your Rybbit server version.');

function parseSession(row: Record<string, unknown>): RealtimeSession {
  if (typeof row.session_id !== 'string' || !row.session_id.trim() || row.session_id === '.' || row.session_id === '..') throw invalid();
  const result = { session_id: row.session_id } as RealtimeSession;
  for (const key of textFields) {
    if (row[key] != null && typeof row[key] !== 'string') throw invalid();
    result[key] = typeof row[key] === 'string' ? row[key] : '';
  }
  for (const key of numberFields) {
    const number = row[key];
    if (number != null && (typeof number !== 'number' || !Number.isFinite(number) || number < 0)) throw invalid();
    result[key] = typeof number === 'number' ? number : null;
  }
  for (const key of ['session_start', 'session_end'] as const) {
    result[key] = normalizeSessionTimestamp(row[key]);
  }
  return result;
}

export function parseRealtimeSessions(value: unknown): RealtimeSession[] {
  if (!value || typeof value !== 'object' || !('data' in value) || !Array.isArray(value.data)) throw invalid();
  const ids = new Set<string>();
  return value.data.map((item: unknown) => {
    const row = record(item);
    const session = parseSession(row);
    // Rybbit reports custom events and automatic interactions separately on list rows.
    for (const key of ['button_clicks', 'copies', 'form_submits', 'input_changes']) {
      const count = row[key];
      if (count == null) continue;
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) throw invalid();
      if (session.events !== null) session.events += count;
    }
    if (ids.has(session.session_id)) throw invalid();
    ids.add(session.session_id);
    return session;
  }).sort((a, b) => Date.parse(b.session_end) - Date.parse(a.session_end));
}

export async function getLiveUserCount(serverUrl: string, siteId: string, signal: AbortSignal, connectionId?: string | null) {
  const config = await getAnalyticsConnection({ serverUrl, connectionId });
  const value = await request(config, `/sites/${encodeURIComponent(siteId)}/live-user-count?minutes=5`, signal);
  if (!value || typeof value !== 'object' || !('count' in value) ||
    typeof value.count !== 'number' || !Number.isSafeInteger(value.count) || value.count < 0) {
    throw new Error('Unexpected live visitor count. Check your Rybbit server version.');
  }
  return value.count;
}

export async function getRealtimeSessions(serverUrl: string, siteId: string, signal: AbortSignal, connectionId?: string | null) {
  const config = await getAnalyticsConnection({ serverUrl, connectionId });
  const query = new URLSearchParams({ past_minutes_start: '30', past_minutes_end: '0', page: '1', limit: '100' });
  return parseRealtimeSessions(await request(config, `/sites/${encodeURIComponent(siteId)}/sessions?${query}`, signal));
}

const eventPageSize = 20;

function record(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}

function dimension(value: unknown) {
  if (value == null) return '';
  if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) return String(value);
  throw invalid();
}

function parseEvent(value: unknown) {
  const row = record(value);
  if (typeof row.type !== 'string' || !row.type.trim()) throw invalid();
  return {
    timestamp: normalizeSessionTimestamp(row.timestamp),
    type: row.type,
    name: dimension(row.event_name),
    title: dimension(row.page_title),
    hostname: dimension(row.hostname),
    path: dimension(row.pathname),
  };
}

export type SessionEvent = ReturnType<typeof parseEvent>;

function parseDetails(value: unknown, sessionId: string, offset: number) {
  const data = record(record(value).data);
  const meta = record(data.session);
  const session = parseSession(meta);
  if (session.session_id !== sessionId || !Array.isArray(data.events)) throw invalid();
  for (const key of ['browser_version', 'operating_system_version', 'language', 'channel'] as const) {
    session[key] = dimension(meta[key]);
  }
  for (const key of ['screen_width', 'screen_height'] as const) {
    const size = meta[key];
    if (size != null && (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0)) throw invalid();
    session[key] = size ?? null;
  }
  const events: SessionEvent[] = data.events.map(parseEvent);
  const pagination = data.pagination == null ? {} : record(data.pagination);
  const { total, hasMore } = pagination;
  if ((total != null && (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0)) ||
    (hasMore != null && typeof hasMore !== 'boolean') ||
    (pagination.offset != null && pagination.offset !== offset)) throw invalid();
  return {
    session, events, total,
    hasMore: hasMore ?? (total != null ? offset + events.length < total : events.length === eventPageSize),
  };
}

export async function getSessionDetails(
  source: { serverUrl: string; siteId: string; connectionId?: string | null },
  sessionId: string, page: number, signal: AbortSignal,
) {
  if (![source.siteId, sessionId].every(id => id.trim() && id !== '.' && id !== '..') ||
    !Number.isSafeInteger(page) || page < 1) throw invalid();
  const config = await getAnalyticsConnection(source);
  const offset = (page - 1) * eventPageSize;
  const query = new URLSearchParams({ limit: String(eventPageSize), offset: String(offset) });
  const path = `/sites/${encodeURIComponent(source.siteId)}/sessions/${encodeURIComponent(sessionId)}`;
  try {
    return parseDetails(await request(config, `${path}?${query}`, signal), sessionId, offset);
  } catch (error) {
    if (error instanceof ConnectionError && error.status === 404) return null;
    throw error;
  }
}
