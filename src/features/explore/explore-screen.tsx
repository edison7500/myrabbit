import { useLanguage } from '@/stores/language';
import { localizedDateRangeLabel } from '@/components/analytics-date-labels';
import { localizeError } from '@/localization/errors';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { ChartSpline } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { getOverview, getTraffic, type Overview, type TrafficPoint } from '@/api/rybbit/client';
import { getBreakdown, type BreakdownPage } from '@/api/rybbit/breakdown';
import { SectionHeading, Surface } from '@/components/analytics-ui';
import { Screen, type ScreenSection } from '@/components/screen';
import { LoadingState, ErrorState, EmptyState } from '@/components/content-state';

import { AnalyticsFilterBar } from '@/components/analytics-filter-bar';
import { toggleAnalyticsFilter } from './analytics-filters';
import { useSession } from '@/stores/session';
import { analyticsBucket, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import { analyticsQueryIdentity, type AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { formatOverviewValue } from '@/features/overview/overview-format';
import { TrendChart, trafficSeries } from '@/features/overview/traffic-chart';
import { ReferrersHeading, ReferrersPreview } from '@/features/referrers/referrers-preview';
import { ExploreCharts, type ExploreChartsHandle } from './explore-charts';
import { ExploreNavigation } from './explore-navigation';

type OverviewLoader = (context: AnalyticsQueryContext, signal: AbortSignal) => Promise<Overview>;
type TrafficLoader = (context: AnalyticsQueryContext, signal: AbortSignal) => Promise<TrafficPoint[]>;
type ReferrersLoader = typeof getBreakdown;

export default function ExploreScreen() {
  const { analyticsContext } = useSession();
  return <Explore key={analyticsContext ? analyticsQueryIdentity(analyticsContext, 'explore') : 'unavailable'} />;
}

export function Explore({ loadOverview = getOverview, loadTraffic = getTraffic, loadReferrers = getBreakdown }: {
  loadOverview?: OverviewLoader;
  loadTraffic?: TrafficLoader;
  loadReferrers?: ReferrersLoader;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const router = useRouter();
  const { dateRange: range, analyticsContext, selectDateRange, selectFilters } = useSession();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [traffic, setTraffic] = useState<TrafficPoint[] | null>(null);
  const [trafficError, setTrafficError] = useState('');
  const [trafficLoading, setTrafficLoading] = useState(true);
  const [referrers, setReferrers] = useState<BreakdownPage | null>(null);
  const [referrersLoading, setReferrersLoading] = useState(true);
  const [referrersError, setReferrersError] = useState('');
  const refreshRequest = useRef<AbortController | null>(null);
  const trafficRetryRequest = useRef<AbortController | null>(null);
  const referrersRetryRequest = useRef<AbortController | null>(null);
  const charts = useRef<ExploreChartsHandle>(null);
  useEffect(() => {
    if (!analyticsContext) return;
    const controller = new AbortController();
    loadOverview(analyticsContext, controller.signal).then(data => { if (!controller.signal.aborted) setOverview(data); })
      .catch(issue => { if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : 'Could not load analytics.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); refreshRequest.current?.abort(); };
  }, [analyticsContext, loadOverview]);

  useEffect(() => {
    if (!analyticsContext) return;
    const controller = new AbortController();
    loadTraffic(analyticsContext, controller.signal).then(data => { if (!controller.signal.aborted) setTraffic(data); })
      .catch(issue => { if (!controller.signal.aborted) setTrafficError(issue instanceof Error ? issue.message : 'Could not load traffic.'); })
      .finally(() => { if (!controller.signal.aborted) setTrafficLoading(false); });
    return () => { controller.abort(); trafficRetryRequest.current?.abort(); };
  }, [analyticsContext, loadTraffic]);

  useEffect(() => {
    if (!analyticsContext) return;
    const controller = new AbortController();
    loadReferrers({ context: analyticsContext, dimension: 'referrer', limit: 5 }, controller.signal)
      .then(page => { if (!controller.signal.aborted) setReferrers(page); })
      .catch(issue => { if (!controller.signal.aborted) setReferrersError(issue instanceof Error ? issue.message : 'Could not load referrers.'); })
      .finally(() => { if (!controller.signal.aborted) setReferrersLoading(false); });
    return () => { controller.abort(); referrersRetryRequest.current?.abort(); };
  }, [analyticsContext, loadReferrers]);

  async function refresh() {
    if (loading || trafficLoading || referrersLoading || refreshRequest.current || !analyticsContext) return;
    const controller = new AbortController();
    refreshRequest.current = controller;
    setRefreshing(true);
    setError('');
    setTrafficError('');
    setReferrersError('');
    const [overviewResult, trafficResult, referrersResult] = await Promise.allSettled([
      loadOverview(analyticsContext, controller.signal),
      loadTraffic(analyticsContext, controller.signal),
      loadReferrers({ context: analyticsContext, dimension: 'referrer', limit: 5 }, controller.signal),
      charts.current?.refresh(),
    ]);
    if (!controller.signal.aborted) {
      if (overviewResult.status === 'fulfilled') {
        setOverview(overviewResult.value);
      }
      else setError(overviewResult.reason instanceof Error ? overviewResult.reason.message : 'Could not refresh analytics.');
      if (trafficResult.status === 'fulfilled') setTraffic(trafficResult.value);
      else setTrafficError(trafficResult.reason instanceof Error ? trafficResult.reason.message : 'Could not refresh traffic.');
      if (referrersResult.status === 'fulfilled') setReferrers(referrersResult.value);
      else setReferrersError(referrersResult.reason instanceof Error ? referrersResult.reason.message : 'Could not refresh referrers.');
      refreshRequest.current = null;
      setRefreshing(false);
    }
  }

  async function retryTraffic() {
    if (refreshRequest.current || trafficLoading || trafficRetryRequest.current || !analyticsContext) return;
    const controller = new AbortController();
    trafficRetryRequest.current = controller;
    setTrafficLoading(true);
    setTrafficError('');
    try {
      const data = await loadTraffic(analyticsContext, controller.signal);
      if (!controller.signal.aborted) setTraffic(data);
    } catch (issue) {
      if (!controller.signal.aborted) setTrafficError(issue instanceof Error ? issue.message : 'Could not load traffic.');
    } finally {
      if (!controller.signal.aborted) {
        trafficRetryRequest.current = null;
        setTrafficLoading(false);
      }
    }
  }

  async function retryReferrers() {
    if (refreshRequest.current || referrersLoading || referrersRetryRequest.current || !analyticsContext) return;
    const controller = new AbortController();
    referrersRetryRequest.current = controller;
    setReferrersLoading(true);
    setReferrersError('');
    try {
      const page = await loadReferrers({ context: analyticsContext, dimension: 'referrer', limit: 5 }, controller.signal);
      if (!controller.signal.aborted) setReferrers(page);
    } catch (issue) {
      if (!controller.signal.aborted) setReferrersError(issue instanceof Error ? issue.message : 'Could not load referrers.');
    } finally {
      if (!controller.signal.aborted) {
        referrersRetryRequest.current = null;
        setReferrersLoading(false);
      }
    }
  }

  const changeRange = useCallback((nextRange: AnalyticsDateRange) => {
    refreshRequest.current?.abort();
    refreshRequest.current = null;
    trafficRetryRequest.current?.abort();
    trafficRetryRequest.current = null;
    referrersRetryRequest.current?.abort();
    referrersRetryRequest.current = null;
    setOverview(null);
    setTraffic(null);
    setReferrers(null);
    setError('');
    setTrafficError('');
    setReferrersError('');
    setLoading(true);
    setTrafficLoading(true);
    setReferrersLoading(true);
    setRefreshing(false);
    selectDateRange(nextRange);
  }, [selectDateRange]);

  const rangeName = localizedDateRangeLabel(range, language);
  const trafficHeader = <SectionHeading title={text('Traffic', '流量')} icon={ChartSpline} accessibilityLabel={text('Open Traffic details', '打开流量详情')} onPress={() => router.push('/traffic')} />;
  const trafficContent = <View style={styles.trafficSection}>
      <View style={styles.legend}>
        <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: colors.accent }]} /><View><Text style={styles.legendLabel}>{text('Visitors', '访客')}</Text><Text selectable style={styles.legendValue}>{formatOverviewValue(overview?.users, 'users', language)}</Text></View></View>
        <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: colors.chartSecondary }]} /><View><Text style={styles.legendLabel}>{text('Pageviews', '浏览量')}</Text><Text selectable style={styles.legendValue}>{formatOverviewValue(overview?.pageviews, 'pageviews', language)}</Text></View></View>
      </View>
      <Surface style={styles.chartCard}>
        {trafficLoading && !traffic ? <LoadingState variant="chart" message={text('Loading traffic…', '正在加载流量…')} /> : null}
        {!trafficLoading && trafficError ? <View style={styles.chartState}><Text accessibilityRole="alert" style={styles.chartStateTitle}>{text('Unable to load traffic', '无法加载流量')}</Text><Text selectable style={styles.chartStateText}>{localizeError(trafficError, language)}</Text><Pressable accessibilityRole="button" onPress={retryTraffic} style={styles.retry}><Text style={styles.retryText}>{text('Try chart again', '重新加载图表')}</Text></Pressable></View> : null}
        {!trafficLoading && !trafficError && traffic?.length === 0 ? <View style={styles.chartState}><Text style={styles.chartStateTitle}>{text('No traffic yet', '暂无流量')}</Text><Text style={styles.chartStateText}>{text('No trend data was recorded for this range.', '此日期范围内暂无趋势数据。')}</Text></View> : null}
        {!trafficError && traffic?.length ? <Pressable accessibilityRole="button" accessibilityLabel={text('Open full Traffic chart', '打开完整流量图表')}
          onPress={() => router.push('/traffic')} style={({ pressed }) => pressed && styles.cardPressed}>
          <TrendChart points={traffic} bucket={analyticsBucket(range)} dateRange={range} timeZone={analyticsContext?.timeZone} series={trafficSeries}
            accessibilityLabel={text(`Traffic trend with ${traffic.length} time buckets`, `流量趋势，共 ${traffic.length} 个时段`)} />
        </Pressable> : null}
      </Surface>
    </View>;
  const renderScreen = (chartSections: ScreenSection[]) => <Screen tabScreen navigationHeader title={text('Explore', '探索')} description={null}
    refreshing={refreshing} onRefresh={refresh} sections={[
    { key: 'traffic', header: trafficHeader, content: trafficContent },
    { key: 'referrers', header: <ReferrersHeading onOpen={() => router.push('/referrers')} />,
      content: <ReferrersPreview page={referrers} loading={referrersLoading} error={referrersError}
        onRetry={retryReferrers} onOpen={() => router.push('/referrers')} showHeader={false} onSelect={value => selectFilters(toggleAnalyticsFilter(analyticsContext?.filters ?? [], 'referrer', value))} /> },
    ...chartSections,
  ]}>
    {process.env.EXPO_OS === 'ios' ? <ExploreNavigation disabled={loading || refreshing} onRangeChange={changeRange} /> : null}
    {analyticsContext?.filters.length ? <AnalyticsFilterBar filters={analyticsContext.filters} onChange={selectFilters} /> : null}
    {loading ? <LoadingState variant="summary" message={text(`Loading ${rangeName.toLowerCase()} analytics…`, `正在加载${rangeName}的分析数据…`)} /> : null}
    {error ? <ErrorState message={localizeError(error, language)} onRetry={refreshing ? undefined : refresh} /> : null}
    {!loading && !error && !overview ? <EmptyState message={text(`No analytics were recorded for ${rangeName.toLowerCase()}.`, `${rangeName}暂无分析数据。`)} /> : null}
  </Screen>;
  return <>{process.env.EXPO_OS !== 'ios' ? <ExploreNavigation disabled={loading || refreshing} onRangeChange={changeRange} /> : null}{analyticsContext ? <ExploreCharts key={analyticsQueryIdentity(analyticsContext, 'charts')} context={analyticsContext} ref={charts} onBrowserSelect={value => selectFilters(toggleAnalyticsFilter(analyticsContext.filters, 'browser', value))}>
    {renderScreen}
  </ExploreCharts> : renderScreen([])}</>;
}

const themedStyles = createThemedStyles(colors => ({
  cardPressed: { opacity: 0.68 },
  trafficSection: { gap: 14 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  dot: { width: 9, height: 9, borderRadius: 999 },
  legendLabel: { color: colors.muted, fontSize: 12 },
  legendValue: { color: colors.text, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  chartCard: { minHeight: 190, justifyContent: 'center' },
  chartState: { minHeight: 150, alignItems: 'center', justifyContent: 'center', gap: 10 },
  chartStateTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  chartStateText: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18 },
  retryText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
}));
