import { request } from './request';
import { loadConnection } from '@/storage/connection';
import type { ConnectionConfig } from '@/storage/connection-config';
import { analyticsBucket } from './date-range';
import { buildAnalyticsContextQuery, buildAnalyticsSnapshotQuery, buildPreviousAnalyticsContextQuery, type AnalyticsQueryContext, type AnalyticsSnapshot } from './analytics-context';

export type Site = { id: string; name: string; domain: string; organization: string };
export type Overview = Partial<Record<'sessions' | 'pageviews' | 'users' | 'pages_per_session' | 'bounce_rate' | 'session_duration', number>>;
export type OverviewMetric = keyof Overview;
export type TrafficPoint = { time: string; users: number; pageviews: number } & Overview;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Unexpected response from Rybbit.');
  return value as Record<string, unknown>;
}

async function connection() {
  const config = await loadConnection();
  if (!config) throw new Error('Configure your Rybbit connection first.');
  return config;
}

export async function getAnalyticsConnection({ serverUrl, connectionId }: Pick<AnalyticsQueryContext, 'serverUrl' | 'connectionId'>) {
  const config = await connection();
  if (config.baseUrl !== serverUrl || (connectionId != null && config.connectionId !== connectionId)) {
    throw new Error('The analytics connection changed. Try again.');
  }
  return config;
}

export async function getSites(signal: AbortSignal, connectionId?: string | null): Promise<Site[]> {
  const config = await connection();
  if (connectionId != null && config.connectionId !== connectionId) throw new Error('The connection changed. Try again.');
  return discoverSites(config, signal);
}

export async function getSitesForConnection(connectionId: string, signal: AbortSignal): Promise<Site[]> {
  const config = await loadConnection(connectionId);
  if (config?.connectionId !== connectionId) throw new Error('This saved connection is no longer available.');
  return discoverSites(config, signal);
}

async function discoverSites(config: ConnectionConfig, signal: AbortSignal): Promise<Site[]> {
  const organizations = await request(config, '/organizations', signal);
  if (!Array.isArray(organizations)) throw new Error('Unexpected organization list from Rybbit.');
  const groups = await Promise.all(organizations.map(async (value) => {
    const org = object(value);
    if (typeof org.id !== 'string') throw new Error('Unexpected organization ID from Rybbit.');
    const response = object(await request(config, `/organizations/${encodeURIComponent(org.id)}/sites`, signal));
    if (!Array.isArray(response.sites)) throw new Error('Unexpected site list from Rybbit.');
    return response.sites.map((value): Site => {
      const site = object(value);
      if (typeof site.siteId !== 'number' && typeof site.siteId !== 'string') throw new Error('Unexpected site ID from Rybbit.');
      return { id: String(site.siteId), name: typeof site.name === 'string' ? site.name : String(site.domain ?? site.siteId),
        domain: typeof site.domain === 'string' ? site.domain : '', organization: typeof org.name === 'string' ? org.name : org.id as string };
    });
  }));
  return Array.from(new Map(groups.flat().map(site => [site.id, site])).values());
}

export async function getOverview(context: AnalyticsQueryContext, signal: AbortSignal, now?: Date): Promise<Overview> {
  const config = await getAnalyticsConnection(context);
  const query = buildAnalyticsContextQuery(context, now);
  const response = object(await request(config, `/sites/${encodeURIComponent(context.siteId)}/overview?${query}`, signal));
  return parseOverview(response);
}

export async function getPreviousOverview(context: AnalyticsQueryContext, signal: AbortSignal, now?: Date): Promise<Overview | null> {
  const query = buildPreviousAnalyticsContextQuery(context, now);
  if (!query) return null;
  const config = await getAnalyticsConnection(context);
  const response = object(await request(config, `/sites/${encodeURIComponent(context.siteId)}/overview?${query}`, signal));
  return parseOverview(response);
}

function parseOverview(response: Record<string, unknown>): Overview {
  const data = object(response.data);
  const overview: Overview = {};
  for (const key of ['sessions', 'pageviews', 'users', 'pages_per_session', 'bounce_rate', 'session_duration'] as const) {
    const value = data[key];
    // Rybbit returns null for ratios/duration when the period has no sessions.
    if (value === null && (key === 'pages_per_session' || key === 'bounce_rate' || key === 'session_duration')) continue;
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value))) throw new Error('Unexpected analytics data from Rybbit.');
    if (typeof value === 'number') overview[key] = value;
  }
  return overview;
}

export async function getTraffic(context: AnalyticsQueryContext, signal: AbortSignal, snapshot?: AnalyticsSnapshot): Promise<TrafficPoint[]> {
  const config = await getAnalyticsConnection(context);
  const query = snapshot ? buildAnalyticsSnapshotQuery(context, snapshot) : buildAnalyticsContextQuery(context);
  query.set('bucket', analyticsBucket(context.dateRange));
  const response = object(await request(config, `/sites/${encodeURIComponent(context.siteId)}/overview/time-series?${query}`, signal));
  if (!Array.isArray(response.data)) throw new Error('Unexpected traffic data from Rybbit.');
  return response.data.map((value): TrafficPoint => {
    const point = object(value);
    if (typeof point.time !== 'string' || typeof point.users !== 'number' || !Number.isFinite(point.users) ||
      typeof point.pageviews !== 'number' || !Number.isFinite(point.pageviews)) {
      throw new Error('Unexpected traffic data from Rybbit.');
    }
    const result: TrafficPoint = { time: point.time, users: point.users, pageviews: point.pageviews };
    // Older self-hosted versions may omit these fields. Preserve absence so a
    // detail page can report incompatibility rather than charting false zeroes.
    for (const metric of ['sessions', 'pages_per_session', 'bounce_rate', 'session_duration'] as const) {
      const value = point[metric];
      if (value === undefined || value === null) continue;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (metric === 'bounce_rate' && value > 100)) {
        throw new Error('Unexpected traffic data from Rybbit.');
      }
      result[metric] = value;
    }
    return result;
  });
}
