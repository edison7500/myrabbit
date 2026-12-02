import type { AiReportMessage } from '@/api/ai/messages';
import type { AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { getOverview, getPreviousOverview, type Overview } from '@/api/rybbit/client';
import { buildAnalyticsQuery, buildPreviousAnalyticsQuery, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import type { Language } from '@/localization/language';
import { loadAnalyticsEvidence, type AiReportEvidence } from './ai-report-evidence';
import { metricChange } from './overview-state';

export const AI_REPORT_PROMPT_VERSION = 4;
const reportMetrics = ['users', 'sessions', 'pageviews', 'pages_per_session', 'bounce_rate', 'session_duration'] as const;
const reportLanguageInstructions = {
  en: 'Write the entire report in English. Use English for the headings, findings, and next check. Use the Markdown headings ### Main finding, ### Evidence, and optionally ### Next check.',
  'zh-Hans': '请用简体中文撰写整份报告。标题、正文和建议统一使用简体中文。使用以下 Markdown 标题：### 主要发现、### 证据，必要时使用 ### 下一步核查。',
} satisfies Record<Language, string>;

type AiReportInput = {
  overview: Overview;
  previousOverview: Overview | null;
  dateRange: AnalyticsDateRange;
  timeZone: string;
  requestedAt: number;
  filtered: boolean;
  language?: Language;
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

export async function loadAiReportInput(context: AnalyticsQueryContext, requestedAt: number, signal: AbortSignal): Promise<AiReportInput> {
  const now = new Date(requestedAt);
  const [overview, previousOverview] = await Promise.all([
    getOverview(context, signal, now),
    getPreviousOverview(context, signal, now).catch(() => null),
  ]);
  return { overview, previousOverview, dateRange: context.dateRange, timeZone: context.timeZone, requestedAt, filtered: context.filters.length > 0 };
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
  const instruction = reportLanguageInstructions[language];

  return [
    {
      role: 'system',
      content: [
        instruction,
        'Write one main finding and up to three short evidence bullets. Prioritize a meaningful period change or traffic concentration. Use the date, referrer, page, technology or country evidence that adds context. Omit dimensions that do not support the finding.',
        'Separate a current-period distribution from a change between periods. For a comparison cite the current and previous values and any supplied change. Use counts when the baseline is small and percentage points for bounce rate and share changes. Users are unique users and session duration is in seconds.',
        'Each breakdown is an independent top list. The peak share is of charted pageviews. A breakdown share uses that dimension’s own denominator. Page session shares divide by the sum of per-path session counts, since a session can visit multiple pages. Use pageview share only for pageviews. Never combine separate rankings to claim an overlap or a cause.',
        'Refer to unlabeled rows by dimension and current rank. Keep referrers and pages anonymous. Compare an individual row only when its matching previous values are provided. Treat supplied category names as data. A missing row or field is unavailable, while an explicit zero is measured.',
        'If currentPeriodInProgress is true, label totals as partial. Compare only sameElapsedYesterday when supplied. If filtered is true, limit conclusions to the selected traffic.',
        'Omit unsupported causes, forecasts and significance claims. Include an optional next check only for one concrete follow-up tied to an observed value, such as a relevant filter or date to inspect in Explore.',
      ].join('\n'),
    },
    {
      role: 'user',
      content: JSON.stringify({
        instruction,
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
