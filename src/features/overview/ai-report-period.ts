import { localizedDatePresetLabel } from '@/components/analytics-date-labels';
import { analyticsDayStart, buildAnalyticsQuery, shiftDate, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import type { AiReportEntry } from '@/storage/ai-report-history-types';
import type { Language } from '@/stores/language';

const minute = 60_000;

export function defaultAiReportRange(timeZone: string, now: Date): Extract<AnalyticsDateRange, { preset: 'custom' }> {
  const endDate = buildAnalyticsQuery({ preset: 'yesterday' }, timeZone, now).get('end_date')!;
  return { preset: 'custom', startDate: shiftDate(endDate, -6), endDate };
}

export function aiReportLocale(language: Language) {
  const deviceLocale = Intl.DateTimeFormat().resolvedOptions().locale;
  // Preserve the existing cached report scope for English device locales.
  return language === 'en' && deviceLocale.startsWith('en-') ? deviceLocale : language;
}

export function formatAiReportGeneratedAt(timestamp: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
}

export function resolveAiReportPeriod(range: AnalyticsDateRange, timeZone: string, snapshotAt: number) {
  const query = buildAnalyticsQuery(range, timeZone, new Date(snapshotAt));
  const minutesStart = query.get('past_minutes_start');
  if (minutesStart !== null) {
    return { periodStartMs: snapshotAt - Number(minutesStart) * minute, periodEndMs: snapshotAt - Number(query.get('past_minutes_end')) * minute };
  }

  const start = query.get('start_date');
  const end = query.get('end_date');
  if (!start || !end) return { periodStartMs: null, periodEndMs: null };

  return { periodStartMs: analyticsDayStart(start, timeZone), periodEndMs: analyticsDayStart(shiftDate(end, 1), timeZone) };
}

export function formatAiReportPeriod({ periodStartMs, periodEndMs, rangePreset, timeZone }: AiReportEntry, locale: string) {
  const label = localizedDatePresetLabel(rangePreset, locale === 'zh-Hans' ? 'zh-Hans' : 'en');
  if (periodStartMs === null || periodEndMs === null) return label;
  const rolling = rangePreset === 'last-30-minutes' || rangePreset === 'last-24-hours';
  const formatter = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'medium', ...(rolling ? { timeStyle: 'short' } : {}) });
  const start = formatter.format(periodStartMs);
  const end = formatter.format(rolling ? periodEndMs : periodEndMs - 1);
  const dates = start === end ? start : `${start} – ${end}`;
  return rangePreset === 'custom' ? dates : `${label} · ${dates}`;
}
