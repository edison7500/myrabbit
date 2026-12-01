import type { AiReportMessage } from '@/api/ai/messages';
import type { AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import type { Overview } from '@/api/rybbit/client';
import { buildAnalyticsQuery, buildPreviousAnalyticsQuery, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import { loadAnalyticsEvidence, type AiReportEvidence } from './ai-report-evidence';
import { metricChange } from './overview-state';

export const AI_REPORT_PROMPT_VERSION = 2;
const reportMetrics = ['users', 'sessions', 'pageviews', 'pages_per_session', 'bounce_rate', 'session_duration'] as const;

type AiReportInput = {
  overview: Overview;
  previousOverview: Overview | null;
  dateRange: AnalyticsDateRange;
  timeZone: string;
  requestedAt: number;
  filtered: boolean;
  language?: string;
  evidence?: AiReportEvidence;
};

function describePeriod(query: URLSearchParams, requestedAt: number) {
  const minutesStart = query.get('past_minutes_start');
  if (minutesStart !== null) {
    const minutesEnd = Number(query.get('past_minutes_end'));
    return {
      approximateStart: new Date(requestedAt - Number(minutesStart) * 60_000).toISOString(),
      approximateEnd: new Date(requestedAt - minutesEnd * 60_000).toISOString(),
    };
  }

  const startDate = query.get('start_date');
  const endDate = query.get('end_date');
  return startDate && endDate ? { startDate, endDateInclusive: endDate } : { allTime: true };
}

function collectMetrics(overview: Overview) {
  const values: Overview = {};
  for (const metric of reportMetrics) {
    const value = overview[metric];
    if (value !== undefined && Number.isFinite(value)) values[metric] = value;
  }
  return values;
}

function collectChanges(current: Overview, previous: Overview) {
  const absoluteChange: Overview = {};
  const relativePercentChange: Overview = {};
  let bounceRatePercentagePointChange: number | undefined;
  for (const metric of reportMetrics) {
    const value = current[metric];
    const baseline = previous[metric];
    if (value === undefined || baseline === undefined) continue;
    const difference = Number((value - baseline).toFixed(2));
    if (!Number.isFinite(difference)) continue;
    if (metric === 'bounce_rate') {
      bounceRatePercentagePointChange = difference;
      continue;
    }
    absoluteChange[metric] = difference;
    const change = metricChange(value, baseline, metric);
    if (change) relativePercentChange[metric] = (change.direction === 'down' ? -1 : 1) * Number(change.percent.toFixed(2));
  }
  return { absoluteChange, relativePercentChange, bounceRatePercentagePointChange };
}

function reportPeriods({ dateRange, timeZone, requestedAt }: Pick<AiReportInput, 'dateRange' | 'timeZone' | 'requestedAt'>) {
  const now = new Date(requestedAt);
  const current = buildAnalyticsQuery(dateRange, timeZone, now);
  const previous = buildPreviousAnalyticsQuery(dateRange, timeZone, now);
  const today = buildAnalyticsQuery({ preset: 'today' }, timeZone, now).get('start_date')!;
  const endDate = current.get('end_date');
  return { current, previous, inProgress: Boolean(endDate && endDate >= today) };
}

export function loadAiReportEvidence(context: AnalyticsQueryContext, input: AiReportInput, signal: AbortSignal) {
  const { previous, inProgress } = reportPeriods(input);
  return loadAnalyticsEvidence(context, input.requestedAt, Boolean(previous && !inProgress), signal);
}

export function buildAiReportMessages({
  overview, previousOverview, dateRange, timeZone, requestedAt, filtered, language = 'en', evidence,
}: AiReportInput): readonly AiReportMessage[] {
  const { current: query, previous: previousQuery, inProgress: currentPeriodInProgress } = reportPeriods({ dateRange, timeZone, requestedAt });
  const current = collectMetrics(overview);
  // The preceding calendar period has ended, so its values cannot be matched to an unfinished range.
  const previous = previousOverview && !currentPeriodInProgress ? collectMetrics(previousOverview) : null;

  return [
    {
      role: 'system',
      content: [
        'Write a brief Markdown report in the supplied language. Translate the section labels “Main finding”, “Evidence”, and optional “Next check” into that language. Use a level-three Markdown heading for each section.',
        'Lead with the strongest observed signal. Explain where traffic is concentrated when a peak bucket or anonymous leading referrer share supports it. In Evidence, pick the few values that support the finding and avoid repeating the dashboard.',
        'The peak share is of charted pageviews. Referrer shares are of sessions counted in the referrer breakdown. Keep the referrer anonymous.',
        'Cite actual values and units. Users are unique users and session duration is in seconds. For a comparison give the current and previous values and a supplied change. Use percentage points for bounce rate and referrer share. When the baseline is small, foreground counts. Zero is measured and missing values are unavailable.',
        'When currentPeriodInProgress is true, describe totals as partial as of dataAsOf in the supplied timezone. Compare only the pageviews in sameElapsedYesterday when supplied, using the same elapsed part of yesterday. When filtered is true, describe the selected traffic only.',
        'Omit unsupported comparisons, causes, forecasts and significance claims. Include Next check only for one concrete investigation tied to a specific observation. Omit general advice.',
      ].join('\n'),
    },
    {
      role: 'user',
      content: JSON.stringify({
        language,
        timeZone,
        filtered,
        preset: dateRange.preset,
        dataAsOf: new Date(requestedAt).toISOString(),
        currentPeriod: describePeriod(query, requestedAt),
        currentPeriodInProgress,
        current,
        comparison: previousQuery ? {
          period: describePeriod(previousQuery, requestedAt),
          ...(previous ? { metrics: previous, ...collectChanges(current, previous) } : {}),
        } : null,
        evidence,
      }),
    },
  ];
}
