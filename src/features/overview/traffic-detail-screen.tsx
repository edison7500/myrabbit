import { useLanguage } from '@/stores/language';
import { localizeError } from '@/localization/errors';
import { analyticsQueryIdentity } from '@/api/rybbit/analytics-context';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { getTraffic, type TrafficPoint } from '@/api/rybbit/client';
import type { AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { analyticsBucket, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import { AnalyticsControls } from '@/components/analytics-controls';
import { EmptyState, ErrorState, LoadingState } from '@/components/content-state';
import { Screen } from '@/components/screen';
import { radii } from '@/constants/theme';
import { useSession } from '@/stores/session';
import { siteHeading } from './overview-state';
import { TrendChart, trafficSeries } from './traffic-chart';

type TrafficLoader = (context: AnalyticsQueryContext, signal: AbortSignal) => Promise<TrafficPoint[]>;

export default function TrafficDetailScreen(props: { loadTraffic?: TrafficLoader }) {
  const { analyticsContext } = useSession();
  return <TrafficDetail key={analyticsContext ? analyticsQueryIdentity(analyticsContext, 'traffic') : 'unavailable'} {...props} />;
}

function TrafficDetail({ loadTraffic = getTraffic }: { loadTraffic?: TrafficLoader }) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { site, dateRange, timeZone, analyticsContext, selectDateRange, selectFilters } = useSession();
  const [points, setPoints] = useState<TrafficPoint[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const refreshRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!analyticsContext) return;
    const controller = new AbortController();
    loadTraffic(analyticsContext, controller.signal)
      .then(result => { if (!controller.signal.aborted) setPoints(result); })
      .catch(issue => { if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : 'Could not load traffic.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); refreshRequest.current?.abort(); };
  }, [analyticsContext, loadTraffic]);

  async function refresh() {
    if (!analyticsContext || loading || refreshRequest.current) return;
    const controller = new AbortController();
    refreshRequest.current = controller;
    setRefreshing(true);
    setError('');
    try {
      const result = await loadTraffic(analyticsContext, controller.signal);
      if (!controller.signal.aborted) setPoints(result);
    } catch (issue) {
      if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : 'Could not refresh traffic.');
    } finally {
      if (!controller.signal.aborted) {
        refreshRequest.current = null;
        setRefreshing(false);
      }
    }
  }

  function changeRange(range: AnalyticsDateRange) {
    refreshRequest.current?.abort();
    refreshRequest.current = null;
    setPoints(null);
    setError('');
    setLoading(true);
    setRefreshing(false);
    selectDateRange(range);
  }

  if (!site || !analyticsContext) return <Redirect href={site ? '/(tabs)/overview' : '/sites'} />;
  return <Screen navigationHeader title={text('Traffic', '流量')} description={
    <AnalyticsControls siteLabel={siteHeading(site, text('Your site analytics.', '站点分析'))} range={dateRange} timeZone={timeZone} filters={analyticsContext?.filters} onFiltersChange={selectFilters}
      disabled={loading || refreshing} onRangeChange={changeRange} />
  } refreshing={refreshing} onRefresh={refresh}>
    <View style={styles.legend}>
      <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: colors.accent }]} /><Text style={styles.legendText}>{text('Visitors', '访客')}</Text></View>
      <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: colors.chartSecondary }]} /><Text style={styles.legendText}>{text('Pageviews', '浏览量')}</Text></View>
    </View>
    {loading ? <LoadingState variant="chart" message={text('Loading traffic…', '正在加载流量…')} /> : null}
    {!loading && error ? <ErrorState message={localizeError(error, language)} onRetry={refresh} /> : null}
    {!loading && !error && points?.length === 0 ? <EmptyState message={text('No traffic was recorded for this range.', '此日期范围内暂无流量记录。')} /> : null}
    {!loading && !error && points?.length ? <View style={styles.chartCard}>
      <TrendChart interactive points={points} bucket={analyticsBucket(dateRange)} dateRange={dateRange} timeZone={timeZone} series={trafficSeries} height={240}
        accessibilityLabel={text(`Traffic trend with ${points.length} time buckets`, `流量趋势，共 ${points.length} 个时段`)} />
    </View> : null}
  </Screen>;
}

const themedStyles = createThemedStyles(colors => ({
  legend: { flexDirection: 'row', gap: 24 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 999 },
  legendText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  chartCard: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 16 },
}));
