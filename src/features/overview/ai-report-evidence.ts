import type { AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { getBreakdown, type BreakdownItem } from '@/api/rybbit/breakdown';
import { getTraffic, type TrafficPoint } from '@/api/rybbit/client';
import { analyticsBucket, isValidCustomRange, type AnalyticsBucket } from '@/api/rybbit/date-range';

type TrafficEvidence = {
  bucket: AnalyticsBucket;
  startLocal: string;
  pageviews: number;
  totalChartedPageviews: number;
  sharePercent: number;
};
type BreakdownMetrics = {
  sessions: number;
  sessionSharePercent: number;
  pageviews?: number;
  pageviewSharePercent?: number;
};
type BreakdownEvidence = {
  rank: number;
  label?: string;
  current: BreakdownMetrics;
  previous?: BreakdownMetrics;
  sessionShareChangePercentagePoints?: number;
};

const breakdownDimensions = [
  ['referrers', 'referrer'],
  ['pages', 'pathname'],
  ['browsers', 'browser'],
  ['operatingSystems', 'operating_system'],
  ['deviceTypes', 'device_type'],
  ['countries', 'country'],
] as const;
type BreakdownName = (typeof breakdownDimensions)[number][0];
type BreakdownDimension = (typeof breakdownDimensions)[number][1];

type ElapsedTodayEvidence = {
  currentPageviews: number;
  previousPageviews: number;
  changePageviews: number;
  changePercent?: number;
};
export type AiReportEvidence = {
  peakPageviews?: TrafficEvidence;
  breakdowns?: Partial<Record<BreakdownName, BreakdownEvidence[]>>;
  sameElapsedYesterday?: ElapsedTodayEvidence;
};

const evidenceTimeout = 5_000;
const currentBreakdownLimit = 3;
const previousBreakdownLimit = 20;
const technologyLabels: Partial<Record<BreakdownDimension, readonly string[]>> = {
  browser: ['Chrome', 'Chrome Mobile', 'Chromium', 'Safari', 'Mobile Safari', 'Firefox', 'Firefox Mobile', 'Edge', 'Opera', 'Brave', 'Samsung Internet'],
  operating_system: ['Windows', 'macOS', 'Mac OS', 'iOS', 'iPadOS', 'Android', 'Linux', 'Ubuntu', 'Chrome OS', 'Chromium OS'],
  device_type: ['Desktop', 'Mobile', 'Tablet', 'Smart TV', 'Console', 'Wearable'],
};
const bucketPrecision: Record<AnalyticsBucket, number> = { minute: 16, hour: 16, day: 10, week: 10, month: 7 };
const timestamp = /^(\d{4}-\d{2}-\d{2})[ T]([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

function localBucketTime(value: string, formatter: Intl.DateTimeFormat) {
  const match = timestamp.exec(value);
  if (!match || !isValidCustomRange(match[1], match[1])) return null;
  // Rybbit's unzoned bucket timestamps already use the requested timezone.
  if (!match[4]) return `${match[1]} ${match[2]}:${match[3]}`;
  const instant = Date.parse(value.replace(' ', 'T'));
  if (!Number.isFinite(instant)) return null;
  const parts = formatter.formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}`;
}

function totalPageviews(points: TrafficPoint[]) {
  if (!points.length) return;
  let total = 0;
  for (const { pageviews } of points) {
    if (!Number.isSafeInteger(pageviews) || pageviews < 0) return;
    total += pageviews;
  }
  if (Number.isSafeInteger(total)) return total;
}

function summarizeTraffic(points: TrafficPoint[], bucket: AnalyticsBucket, timeZone: string, totalChartedPageviews: number): TrafficEvidence | undefined {
  if (points.length < 2 || totalChartedPageviews === 0) return;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  let peak: { startLocal: string; pageviews: number } | undefined;
  let tied = false;
  const seen = new Set<string>();
  for (const { time, pageviews } of points) {
    const startLocal = localBucketTime(time, formatter)?.slice(0, bucketPrecision[bucket]);
    if (!startLocal || seen.has(startLocal)) return;
    seen.add(startLocal);
    if (peak && pageviews < peak.pageviews) continue;
    if (peak && pageviews === peak.pageviews) { tied = true; continue; }
    peak = { startLocal, pageviews };
    tied = false;
  }
  if (!peak || tied) return;
  return { ...peak, bucket, totalChartedPageviews, sharePercent: Number((peak.pageviews * 100 / totalChartedPageviews).toFixed(2)) };
}

function compareElapsedPageviews(currentPageviews: number, previousPageviews: number): ElapsedTodayEvidence {
  const changePageviews = currentPageviews - previousPageviews;
  const changePercent = previousPageviews > 0
    ? Number((changePageviews * 100 / previousPageviews).toFixed(2)) : undefined;
  return { currentPageviews, previousPageviews, changePageviews, changePercent };
}

function safeBreakdownLabel(dimension: BreakdownDimension, value: string) {
  const label = value.trim();
  if (dimension === 'country' && /^[a-zA-Z]{2}$/.test(label)) return label.toUpperCase();
  return technologyLabels[dimension]?.find(known => known.toLowerCase() === label.toLowerCase());
}

function breakdownMetrics(item: BreakdownItem, dimension: BreakdownDimension): BreakdownMetrics {
  const metrics: BreakdownMetrics = { sessions: item.count, sessionSharePercent: item.percentage };
  if (dimension === 'pathname') {
    if (item.pageviews !== undefined && Number.isSafeInteger(item.pageviews)) metrics.pageviews = item.pageviews;
    if (item.pageviewsPercentage !== undefined && item.pageviewsPercentage <= 100) metrics.pageviewSharePercent = item.pageviewsPercentage;
  }
  return metrics;
}

function summarizeBreakdown(dimension: BreakdownDimension, current: BreakdownItem[], previous: BreakdownItem[]): BreakdownEvidence[] {
  return current.slice(0, currentBreakdownLimit).flatMap((item, index) => {
    if (!item.value.trim() || item.count === 0) return [];
    const label = safeBreakdownLabel(dimension, item.value);
    const baseline = previous.find(candidate => candidate.value === item.value && candidate.count > 0);
    const row: BreakdownEvidence = { rank: index + 1, current: breakdownMetrics(item, dimension) };
    if (label) row.label = label;
    if (baseline) {
      row.previous = breakdownMetrics(baseline, dimension);
      row.sessionShareChangePercentagePoints = Number((item.percentage - baseline.percentage).toFixed(2));
    }
    return [row];
  });
}

export async function loadAnalyticsEvidence(
  context: AnalyticsQueryContext,
  requestedAt: number,
  compare: boolean,
  signal: AbortSignal,
): Promise<AiReportEvidence | undefined> {
  if (signal.aborted) return;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel);
  const timeout = setTimeout(cancel, evidenceTimeout);
  const snapshot = { requestedAt };
  const stopped = new Promise<undefined>(resolve => {
    controller.signal.addEventListener('abort', () => resolve(undefined), { once: true });
  });
  function optional<T>(request: Promise<T>) {
    return Promise.race([request.catch(() => undefined), stopped]);
  }
  try {
    const [traffic, priorElapsedTraffic, groups] = await Promise.all([
      optional(getTraffic(context, controller.signal, snapshot)),
      context.dateRange.preset === 'today'
        ? optional(getTraffic(context, controller.signal, { ...snapshot, period: 'previous-elapsed-today' }))
        : undefined,
      Promise.all(breakdownDimensions.map(async ([name, dimension]) => {
        const [current, previous] = await Promise.all([
          optional(getBreakdown({ context, dimension, limit: currentBreakdownLimit }, controller.signal, snapshot)),
          compare && (dimension === 'referrer' || dimension === 'pathname')
            ? optional(getBreakdown({ context, dimension, limit: previousBreakdownLimit }, controller.signal, { ...snapshot, period: 'previous' }))
            : undefined,
        ]);
        return [name, summarizeBreakdown(dimension, current?.items ?? [], previous?.items.slice(0, previousBreakdownLimit) ?? [])] as const;
      })),
    ]);
    if (signal.aborted) return;
    const currentPageviews = traffic ? totalPageviews(traffic) : undefined;
    const previousPageviews = priorElapsedTraffic ? totalPageviews(priorElapsedTraffic) : undefined;
    const sameElapsedYesterday = currentPageviews !== undefined && previousPageviews !== undefined
      ? compareElapsedPageviews(currentPageviews, previousPageviews) : undefined;
    const peakPageviews = traffic && currentPageviews !== undefined
      ? summarizeTraffic(traffic, analyticsBucket(context.dateRange), context.timeZone, currentPageviews) : undefined;
    const availableGroups = groups.filter(([, rows]) => rows.length);
    if (peakPageviews || availableGroups.length || sameElapsedYesterday) return {
      ...(peakPageviews && { peakPageviews }),
      ...(availableGroups.length && { breakdowns: Object.fromEntries(availableGroups) }),
      ...(sameElapsedYesterday && { sameElapsedYesterday }),
    };
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}
