import { buildAnalyticsQuery, shiftDate, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import type { Language } from '@/stores/language';

const dayMs = 86_400_000;

export function shiftVisitorRange(range: AnalyticsDateRange, timeZone: string, direction: -1 | 1, now = new Date()): AnalyticsDateRange | null {
  const current = buildAnalyticsQuery(range, timeZone, now);
  const start = current.get('start_date');
  const end = current.get('end_date');
  if (!start || !end) return null;
  const today = buildAnalyticsQuery({ preset: 'today' }, timeZone, now).get('start_date')!;
  const days = (Date.parse(end) - Date.parse(start)) / dayMs + 1;
  const startDate = shiftDate(start, direction * days);
  if (startDate > today) return null;
  const endDate = shiftDate(end, direction * days);
  if (startDate === endDate) {
    if (startDate === today) return { preset: 'today' };
    if (startDate === shiftDate(today, -1)) return { preset: 'yesterday' };
  }
  return { preset: 'custom', startDate, endDate };
}

export function activityWeeks(timeZone: string, now = new Date()) {
  const end = buildAnalyticsQuery({ preset: 'today' }, timeZone, now).get('start_date')!;
  const monthsAgo = new Date(`${end}T00:00:00Z`);
  const dayOfMonth = monthsAgo.getUTCDate();
  monthsAgo.setUTCDate(1);
  monthsAgo.setUTCMonth(monthsAgo.getUTCMonth() - 4);
  const monthEnd = new Date(monthsAgo);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
  monthsAgo.setUTCDate(Math.min(dayOfMonth, monthEnd.getUTCDate()));
  const start = monthsAgo.toISOString().slice(0, 10);
  const firstMonday = shiftDate(start, -((monthsAgo.getUTCDay() + 6) % 7));
  const weekCount = Math.floor((Date.parse(end) - Date.parse(firstMonday)) / (7 * dayMs)) + 1;
  return Array.from({ length: weekCount }, (_, week) => {
    const monday = shiftDate(firstMonday, week * 7);
    const days = Array.from({ length: 7 }, (_, day) => shiftDate(monday, day));
    return { monday, days, month: week === 0 ? start : days.find(day => day.endsWith('-01') && day <= end), start, end };
  });
}

export function relativeVisitTime(timestamp: string | null, now: number, locale: Language) {
  if (!timestamp) return '—';
  const timestampMs = Date.parse(timestamp);
  if (!Number.isFinite(timestampMs)) return '—';
  const elapsed = Math.max(0, now - timestampMs);
  if (elapsed < 1000) return locale === 'zh-Hans' ? '刚刚' : 'Just now';
  const units = [[dayMs, 'day', '天'], [3_600_000, 'hour', '小时'], [60_000, 'minute', '分钟'], [1000, 'second', '秒']] as const;
  const [milliseconds, unit, chinese] = units.find(([size]) => elapsed >= size) ?? units[3];
  const count = Math.floor(elapsed / milliseconds);
  return locale === 'zh-Hans' ? `${count} ${chinese}前` : `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

export function trackedPageUrl(path: string, domain: string) {
  if (!path.startsWith('/') || path.startsWith('//') || !domain) return null;
  try {
    const site = new URL(`https://${domain}`);
    const page = new URL(path, site);
    return page.origin === site.origin ? page.href : null;
  } catch {
    return null;
  }
}
