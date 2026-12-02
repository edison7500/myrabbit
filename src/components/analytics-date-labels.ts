import { analyticsDateLabels, dateRangeLabel, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import type { Language } from '@/stores/language';

const chineseLabels = {
  'last-30-minutes': '最近 30 分钟',
  'last-24-hours': '最近 24 小时',
  today: '今天',
  yesterday: '昨天',
  'last-7-days': '最近 7 天',
  'last-30-days': '最近 30 天',
  'this-week': '本周',
  'this-month': '本月',
  'this-year': '今年',
  'all-time': '全部时间',
  custom: '自定义',
} satisfies Record<AnalyticsDateRange['preset'], string>;

export function localizedDatePresetLabel(preset: AnalyticsDateRange['preset'], language: Language) {
  return language === 'zh-Hans' ? chineseLabels[preset] : analyticsDateLabels[preset];
}

export function localizedDateRangeLabel(range: AnalyticsDateRange, language: Language) {
  return range.preset === 'custom' ? dateRangeLabel(range) : localizedDatePresetLabel(range.preset, language);
}
