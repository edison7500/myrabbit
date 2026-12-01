import { useLanguage } from '@/stores/language';
import { localizedDateRangeLabel } from '@/components/analytics-date-labels';
import { localizeError } from '@/localization/errors';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { ArrowDown, ArrowUp, Users, Repeat2, Eye, Layers, CornerUpLeft, Timer } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { getOverview, getPreviousOverview, type Overview } from '@/api/rybbit/client';
import { MetricCard } from '@/components/analytics-ui';
import { Screen } from '@/components/screen';
import { AnalyticsControls } from '@/components/analytics-controls';
import { LoadingState, ErrorState, EmptyState } from '@/components/content-state';
import { spacing } from '@/constants/theme';
import { useSession } from '@/stores/session';
import type { AnalyticsDateRange } from '@/api/rybbit/date-range';
import { analyticsQueryIdentity, type AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { hasOverviewData, metricChange, siteHeading } from './overview-state';
import { formatOverviewValue } from './overview-format';
import { currentWidgetRevision, syncDashboardWidget } from '@/features/widgets/widget-sync';
import { metricDefinitions, metricOrder, type MetricType } from '@/features/metrics/metric-types';
import { AiReportCard } from './ai-report-card';

type OverviewLoader = (context: AnalyticsQueryContext, signal: AbortSignal, now: Date) => Promise<Overview>;
type PreviousOverviewLoader = (context: AnalyticsQueryContext, signal: AbortSignal, now: Date) => Promise<Overview | null>;
type OverviewResult<T> = { overview: T; requestedAt: number };

const metricIcons = {
  visitors: Users, sessions: Repeat2, pageviews: Eye, pages_per_session: Layers,
  bounce_rate: CornerUpLeft, avg_session_duration: Timer,
} satisfies Record<MetricType, typeof Users>;

export default function OverviewScreen() {
  const { analyticsContext } = useSession();
  return <Dashboard key={analyticsContext ? analyticsQueryIdentity(analyticsContext, 'overview') : 'unavailable'} />;
}

export function Dashboard({ loadOverview = getOverview, loadPreviousOverview = getPreviousOverview }: {
  loadOverview?: OverviewLoader;
  loadPreviousOverview?: PreviousOverviewLoader;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const { site, dateRange: range, timeZone, analyticsContext, connectionId, selectDateRange, selectFilters } = useSession();
  const [currentResult, setCurrentResult] = useState<OverviewResult<Overview> | null>(null);
  const [previousResult, setPreviousResult] = useState<OverviewResult<Overview | null> | null>(null);
  const overview = currentResult?.overview ?? null;
  const previousOverview = previousResult?.overview ?? null;
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reportRevision, setReportRevision] = useState(0);
  const refreshRequest = useRef<AbortController | null>(null);
  const comparisonRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!analyticsContext) return;
    const controller = new AbortController();
    const requestedAt = Date.now();
    const now = new Date(requestedAt);
    const widgetRevision = currentWidgetRevision();
    let loaded: { overview: Overview; updatedAt: number } | null = null;
    let previous: Overview | null = null;
    comparisonRequest.current = controller;
    const comparison = (range.preset === 'all-time' ? Promise.resolve(null) : loadPreviousOverview(analyticsContext, controller.signal, now))
      .then(data => { if (!controller.signal.aborted) { previous = data; setPreviousResult({ overview: data, requestedAt }); } })
      .catch(() => { if (!controller.signal.aborted) setPreviousResult({ overview: null, requestedAt }); });
    // Render current data immediately; cache only a comparison from this request.
    const current = loadOverview(analyticsContext, controller.signal, now).then(data => {
      if (!controller.signal.aborted) {
        setCurrentResult({ overview: data, requestedAt });
        loaded = { overview: data, updatedAt: Date.now() };
      }
    }).catch(issue => { if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : 'Could not load analytics.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    void Promise.all([current, comparison]).then(() => {
      if (loaded && site && !controller.signal.aborted) void syncDashboardWidget({
        context: analyticsContext, site, ...loaded, previous, requestedAt, widgetRevision, signal: controller.signal,
      });
    });
    return () => { controller.abort(); refreshRequest.current?.abort(); comparisonRequest.current = null; };
  }, [analyticsContext, loadOverview, loadPreviousOverview, range.preset, site]);

  async function refresh() {
    if (loading || refreshRequest.current || !analyticsContext) return;
    comparisonRequest.current?.abort();
    comparisonRequest.current = null;
    const controller = new AbortController();
    const requestedAt = Date.now();
    const now = new Date(requestedAt);
    const widgetRevision = currentWidgetRevision();
    refreshRequest.current = controller;
    setRefreshing(true);
    setReportRevision(revision => revision + 1);
    setError('');
    const [overviewResult, comparisonResult] = await Promise.allSettled([
      loadOverview(analyticsContext, controller.signal, now),
      range.preset === 'all-time' ? Promise.resolve(null) : loadPreviousOverview(analyticsContext, controller.signal, now),
    ]);
    if (!controller.signal.aborted) {
      if (overviewResult.status === 'fulfilled') {
        const comparison = comparisonResult.status === 'fulfilled' ? comparisonResult.value : null;
        setCurrentResult({ overview: overviewResult.value, requestedAt });
        setPreviousResult({ overview: comparison, requestedAt });
        if (site) void syncDashboardWidget({ context: analyticsContext, site, overview: overviewResult.value,
          previous: comparison,
          requestedAt, updatedAt: Date.now(), widgetRevision, signal: controller.signal });
      }
      else setError(overviewResult.reason instanceof Error ? overviewResult.reason.message : 'Could not refresh analytics.');
      refreshRequest.current = null;
      setRefreshing(false);
    }
  }

  function changeRange(nextRange: AnalyticsDateRange) {
    refreshRequest.current?.abort();
    refreshRequest.current = null;
    comparisonRequest.current?.abort();
    comparisonRequest.current = null;
    setCurrentResult(null);
    setPreviousResult(null);
    setError('');
    setLoading(true);
    setRefreshing(false);
    selectDateRange(nextRange, { syncFromDashboard: true });
  }

  const rangeName = localizedDateRangeLabel(range, language);
  const reportMetricsReady = !loading && !refreshing && !error && currentResult &&
    currentResult.requestedAt === previousResult?.requestedAt && hasOverviewData(currentResult.overview);
  return <Screen tabScreen navigationHeader title={text('Dashboard', '概览')} description={
    <AnalyticsControls siteLabel={siteHeading(site, text('Your site analytics.', '站点分析'))} range={range} timeZone={timeZone} filters={analyticsContext?.filters} onFiltersChange={selectFilters} disabled={loading || refreshing} onRangeChange={changeRange} />
  } refreshing={refreshing} onRefresh={refresh}>
    {loading ? <LoadingState variant="cards" message={text(`Loading ${rangeName.toLowerCase()} analytics…`, `正在加载${rangeName}的分析数据…`)} /> : null}
    {error ? <ErrorState message={localizeError(error, language)} onRetry={refreshing ? undefined : refresh} /> : null}
    {!loading && !error && !hasOverviewData(overview) ? <EmptyState message={text(`No analytics were recorded for ${rangeName.toLowerCase()}.`, `${rangeName}暂无分析数据。`)} /> : null}
    {hasOverviewData(overview) && overview ? <View style={[styles.grid, fontScale > 1.3 && styles.singleColumn]}>{metricOrder.map(metric => {
      const { title, titleZh, apiMetric: key } = metricDefinitions[metric];
      const label = text(title, titleZh);
      const change = metricChange(overview[key], previousOverview?.[key], key);
      const changeColor = change?.tone === 'positive' ? colors.positive : change?.tone === 'negative' ? colors.danger : colors.muted;
      const changeDirection = change?.direction === 'up' ? text('Up', '上升') : change?.direction === 'down' ? text('Down', '下降') : text('No change', '无变化');
      const trend = change ? <View style={styles.change} accessibilityLabel={text(`${changeDirection} ${change.percent.toFixed(1)} percent from previous period`, `较上一周期${changeDirection} ${change.percent.toFixed(1)}%`)}>
        {change.direction === 'up' ? <ArrowUp size={14} strokeWidth={2.4} color={changeColor} accessible={false} /> : null}
        {change.direction === 'down' ? <ArrowDown size={14} strokeWidth={2.4} color={changeColor} accessible={false} /> : null}
        <Text style={[styles.changeText, { color: changeColor }]}>{change.percent.toFixed(1)}%</Text>
        <Text style={styles.comparisonLabel}>{text('vs prior', '较上一周期')}</Text>
      </View> : null;
      return <MetricCard key={metric} label={label} value={formatOverviewValue(overview[key], key, language)} trend={trend} icon={metricIcons[metric]}
        singleColumn={fontScale > 1.3}
        accessibilityLabel={text(`Open ${label} chart`, `打开${label}图表`)}
        onPress={() => router.push(`/metrics/${metric}`)} />;
    })}</View> : null}
    {analyticsContext ? <AiReportCard key={reportRevision} connectionId={connectionId} context={analyticsContext}
      input={reportMetricsReady ? { overview: currentResult.overview, previousOverview, requestedAt: currentResult.requestedAt,
        dateRange: range, timeZone, filtered: analyticsContext.filters.length > 0 } : null}
      waiting={loading || refreshing || (!!currentResult && previousResult?.requestedAt !== currentResult.requestedAt && !error)}
      onOpenSettings={() => router.navigate('/(tabs)/settings')} /> : null}
  </Screen>;
}

const themedStyles = createThemedStyles(colors => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  singleColumn: { flexDirection: 'column' },
  change: { minHeight: 18, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 2 },
  changeText: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  comparisonLabel: { color: colors.muted, fontSize: 12, marginLeft: spacing.xs },
}));
