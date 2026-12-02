import type { OverviewMetric } from '@/api/rybbit/client';
import type { Language } from '@/stores/language';
import { formatMetricValue } from '@/features/metrics/metric-format';

// The widget uses the default presentation.
export function formatOverviewValue(value: number | undefined, metric: OverviewMetric, language?: Language) {
  if (value === undefined || !Number.isFinite(value)) return '—';
  if (metric === 'bounce_rate') return `${Math.round(value)}%`;
  if (metric === 'session_duration') return formatMetricValue(value, metric, language);
  if (metric === 'pages_per_session') return value.toFixed(1);
  if (language === 'zh-Hans' && value >= 10_000) return new Intl.NumberFormat(language, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
  if (language === 'zh-Hans') return value.toLocaleString(language, { maximumFractionDigits: 0 });
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
}
