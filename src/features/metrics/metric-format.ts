import type { Language } from '@/stores/language';
import type { OverviewMetric } from '@/api/rybbit/client';

export const metricLabels: Record<OverviewMetric, string> = {
  users: 'Visitors', sessions: 'Sessions', pageviews: 'Pageviews',
  pages_per_session: 'Pages per Session', bounce_rate: 'Bounce Rate', session_duration: 'Session Duration',
};

export const metricLabelsZh: Record<OverviewMetric, string> = {
  users: '访客', sessions: '会话数', pageviews: '浏览量',
  pages_per_session: '每次会话浏览页数', bounce_rate: '跳出率', session_duration: '会话时长',
};

export function formatMetricValue(value: number, metric: OverviewMetric, language?: Language) {
  if (metric === 'bounce_rate') return `${Number(value.toFixed(1))}%`;
  if (metric === 'pages_per_session') return value.toFixed(1);
  if (metric === 'session_duration') {
    const seconds = Math.round(value);
    return language === 'zh-Hans' ? `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  }
  return value.toLocaleString(language === 'zh-Hans' ? language : undefined, { maximumFractionDigits: 0 });
}
