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
type ReferrerShare = { sessions: number; sharePercent: number };
type ReferrerEvidence = {
  current: ReferrerShare;
  previous?: ReferrerShare;
  changePercentagePoints?: number;
};
type ElapsedTodayEvidence = {
  currentPageviews: number;
  previousPageviews: number;
  changePageviews: number;
  changePercent?: number;
};
export type AiReportEvidence = {
  peakPageviews?: TrafficEvidence;
  leadingReferrer?: ReferrerEvidence;
  sameElapsedYesterday?: ElapsedTodayEvidence;
};

const evidenceTimeout = 5_000;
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

function summarizeReferrer(current: BreakdownItem | undefined, previous: BreakdownItem[] | undefined): ReferrerEvidence | undefined {
  if (!current?.value.trim() || !current.count || !current.percentage) return;
  const share = (item: BreakdownItem) => ({ sessions: item.count, sharePercent: item.percentage });
  const baseline = previous?.find(item => item.value === current.value && item.count > 0);
  return baseline ? {
    current: share(current), previous: share(baseline),
    changePercentagePoints: Number((current.percentage - baseline.percentage).toFixed(2)),
  } : { current: share(current) };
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
  try {
    const [traffic, current, previous, priorElapsedTraffic] = await Promise.allSettled([
      getTraffic(context, controller.signal, snapshot),
      getBreakdown({ context, dimension: 'referrer', limit: 1 }, controller.signal, snapshot),
      compare
        ? getBreakdown({ context, dimension: 'referrer', limit: 20 }, controller.signal, { ...snapshot, period: 'previous' })
        : Promise.resolve(undefined),
      context.dateRange.preset === 'today'
        ? getTraffic(context, controller.signal, { ...snapshot, period: 'previous-elapsed-today' })
        : Promise.resolve(undefined),
    ]);
    if (signal.aborted) return;
    const currentPageviews = traffic.status === 'fulfilled' ? totalPageviews(traffic.value) : undefined;
    const previousPageviews = priorElapsedTraffic.status === 'fulfilled' && priorElapsedTraffic.value
      ? totalPageviews(priorElapsedTraffic.value) : undefined;
    const sameElapsedYesterday = currentPageviews !== undefined && previousPageviews !== undefined
      ? compareElapsedPageviews(currentPageviews, previousPageviews) : undefined;
    const peakPageviews = traffic.status === 'fulfilled' && currentPageviews !== undefined
      ? summarizeTraffic(traffic.value, analyticsBucket(context.dateRange), context.timeZone, currentPageviews) : undefined;
    const leadingReferrer = current.status === 'fulfilled'
      ? summarizeReferrer(current.value.items[0], previous.status === 'fulfilled' ? previous.value?.items : undefined) : undefined;
    if (peakPageviews || leadingReferrer || sameElapsedYesterday) return {
      ...(peakPageviews && { peakPageviews }), ...(leadingReferrer && { leadingReferrer }), ...(sameElapsedYesterday && { sameElapsedYesterday }),
    };
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}
