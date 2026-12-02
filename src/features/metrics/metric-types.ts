import type { OverviewMetric } from '@/api/rybbit/client';

export const metricDefinitions = {
  visitors: { title: 'Unique Users', titleZh: '独立访客', apiMetric: 'users' },
  sessions: { title: 'Sessions', titleZh: '会话数', apiMetric: 'sessions' },
  pageviews: { title: 'Pageviews', titleZh: '浏览量', apiMetric: 'pageviews' },
  pages_per_session: { title: 'Pages per Session', titleZh: '每次会话浏览页数', apiMetric: 'pages_per_session' },
  bounce_rate: { title: 'Bounce Rate', titleZh: '跳出率', apiMetric: 'bounce_rate' },
  avg_session_duration: { title: 'Session Duration', titleZh: '会话时长', apiMetric: 'session_duration' },
} as const satisfies Record<string, { title: string; titleZh: string; apiMetric: OverviewMetric }>;

export type MetricType = keyof typeof metricDefinitions;
export const metricOrder = Object.keys(metricDefinitions) as MetricType[];

export function isMetricType(value: string): value is MetricType {
  return Object.hasOwn(metricDefinitions, value);
}
