import { useLanguage } from '@/stores/language';
import { localizeError } from '@/localization/errors';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { analyticsQueryIdentity, type AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { appendBreakdownPage, getBreakdown, type AcquisitionDimension, type BreakdownItem } from '@/api/rybbit/breakdown';
import type { Site } from '@/api/rybbit/client';
import type { AnalyticsDateRange } from '@/api/rybbit/date-range';
import { AnalyticsControls } from '@/components/analytics-controls';
import { EmptyState, ErrorState, LoadingState } from '@/components/content-state';

import { siteHeading } from '@/features/overview/overview-state';
import { toggleAnalyticsFilter } from '@/features/explore/analytics-filters';
import { useSession } from '@/stores/session';
import { AcquisitionTabs, acquisitionDimensionLabel, acquisitionScopeLabels, isUtmDimension } from './acquisition-tabs';
import { useAcquisitionSelection } from './acquisition-selection';
import { RankedList, RankedListMessage } from './ranked-list';

const pageSize = 25;
type BreakdownLoader = typeof getBreakdown;

export default function ReferrersScreen({ loadBreakdown = getBreakdown, initialDimension }: {
  loadBreakdown?: BreakdownLoader;
  initialDimension?: AcquisitionDimension;
}) {
  const { site, dateRange, timeZone, analyticsContext, selectDateRange } = useSession();
  const acquisition = useAcquisitionSelection(initialDimension);
  if (!site || !analyticsContext) return <Redirect href={site ? '/(tabs)/overview' : '/sites'} />;
  const identity = analyticsQueryIdentity(analyticsContext, 'metric', { limit: pageSize, page: 1, parameter: acquisition.dimension });
  return <ReferrerBreakdown key={identity} site={site} context={analyticsContext} dateRange={dateRange} timeZone={timeZone}
    selectDateRange={selectDateRange} loadBreakdown={loadBreakdown} acquisition={acquisition} />;
}

function ReferrerBreakdown({ site, context: analyticsContext, dateRange, timeZone, selectDateRange, loadBreakdown, acquisition }: {
  site: Site;
  context: AnalyticsQueryContext;
  dateRange: AnalyticsDateRange;
  timeZone: string;
  selectDateRange: (range: AnalyticsDateRange) => void;
  loadBreakdown: BreakdownLoader;
  acquisition: ReturnType<typeof useAcquisitionSelection>;
}) {
  const { selectFilters } = useSession();
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { dimension } = acquisition;
  const isReferrer = dimension === 'referrer';
  const [scope, scopeZh] = acquisitionScopeLabels(dimension);
  const label = acquisitionDimensionLabel(dimension, text);
  const loadError = isReferrer ? 'Could not load referrers.' : 'Could not load this chart.';
  const [items, setItems] = useState<BreakdownItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [loadMoreError, setLoadMoreError] = useState('');
  const initialRequest = useRef<AbortController | null>(null);
  const refreshRequest = useRef<AbortController | null>(null);
  const pageRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    initialRequest.current = controller;
    loadBreakdown({ context: analyticsContext, dimension, limit: pageSize }, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setItems(result.items);
        setTotalCount(result.totalCount);
        setNextPage(result.nextPage);
      })
      .catch(issue => {
        if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : loadError);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          initialRequest.current = null;
          setLoading(false);
        }
      });
    return () => {
      controller.abort();
      refreshRequest.current?.abort();
      pageRequest.current?.abort();
    };
  }, [analyticsContext, dimension, loadBreakdown, loadError]);

  async function refresh() {
    if (refreshRequest.current) return;
    initialRequest.current?.abort();
    pageRequest.current?.abort();
    pageRequest.current = null;
    const controller = new AbortController();
    refreshRequest.current = controller;
    setRefreshing(true);
    setLoadingMore(false);
    setError('');
    setLoadMoreError('');
    try {
      const result = await loadBreakdown({ context: analyticsContext, dimension, limit: pageSize }, controller.signal);
      if (!controller.signal.aborted) {
        setItems(result.items);
        setTotalCount(result.totalCount);
        setNextPage(result.nextPage);
      }
    } catch (issue) {
      if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : isReferrer ? 'Could not refresh referrers.' : loadError);
    } finally {
      if (!controller.signal.aborted) {
        refreshRequest.current = null;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  async function loadMore(force = false) {
    if (nextPage === null || loading || refreshing || loadingMore || pageRequest.current ||
      (loadMoreError && !force)) return;
    const controller = new AbortController();
    pageRequest.current = controller;
    setLoadingMore(true);
    setLoadMoreError('');
    try {
      const result = await loadBreakdown({ context: analyticsContext, dimension, page: nextPage, limit: pageSize }, controller.signal);
      if (!controller.signal.aborted) {
        setItems(current => appendBreakdownPage(current, result));
        setTotalCount(result.totalCount);
        setNextPage(result.nextPage);
      }
    } catch (issue) {
      if (!controller.signal.aborted) setLoadMoreError(issue instanceof Error ? issue.message : isReferrer ? 'Could not load more referrers.' : loadError);
    } finally {
      if (!controller.signal.aborted) {
        pageRequest.current = null;
        setLoadingMore(false);
      }
    }
  }

  function changeRange(nextRange: AnalyticsDateRange) {
    initialRequest.current?.abort();
    refreshRequest.current?.abort();
    pageRequest.current?.abort();
    selectDateRange(nextRange);
  }

  const header = <View style={styles.header}>
    <AnalyticsControls siteLabel={siteHeading(site, text('Your site analytics.', '站点分析'))} range={dateRange} timeZone={timeZone} filters={analyticsContext.filters} onFiltersChange={selectFilters}
      disabled={loading || refreshing} onRangeChange={changeRange} />
    <AcquisitionTabs {...acquisition} />
    <View style={styles.sectionHeading}>
      <View style={styles.sectionCopy}>
        <Text style={styles.description}>{isReferrer ? text('Where sessions came from for the selected range.', '所选日期范围内的会话来源。')
          : isUtmDimension(dimension) ? `UTM ${label}` : label}</Text>
      </View>
      <Text style={styles.metric}>{text('Sessions', '会话数')}</Text>
    </View>
    {error && items.length ? <View accessibilityRole="alert" style={styles.inlineError}>
      <Text selectable style={styles.inlineErrorText}>{localizeError(error, language)}</Text>
      <Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}><Text style={styles.retryText}>{text('Try again', '重试')}</Text></Pressable>
    </View> : null}
  </View>;

  const empty = loading || (refreshing && !items.length)
    ? <LoadingState message={text(`Loading ${scope}…`, `正在加载${scopeZh}…`)} />
    : error
      ? <ErrorState message={localizeError(error, language)} onRetry={refresh} />
      : <EmptyState message={isReferrer
        ? text('No attributed referrers were recorded for this range. Direct-only sessions are not included.', '此日期范围内暂无可归因的引荐来源。统计仅包含有引荐来源的会话。')
        : text(`No ${scope} data for this range.`, `此日期范围内暂无${scopeZh}数据。`)} />;

  const footer = items.length ? <View style={styles.footer}>
    {loadingMore ? <ActivityIndicator accessibilityLabel={text(`Loading more ${scope}`, `正在加载更多${scopeZh}`)} color={colors.accent} /> : null}
    {loadMoreError ? <>
      <RankedListMessage>{localizeError(loadMoreError, language)}</RankedListMessage>
      <Pressable accessibilityRole="button" onPress={() => loadMore(true)} style={styles.retry}><Text style={styles.retryText}>{text('Try loading more', '重试加载更多')}</Text></Pressable>
    </> : null}
    {!loadingMore && !loadMoreError ? <RankedListMessage>{isReferrer
      ? text(`Showing ${items.length.toLocaleString()} of ${totalCount.toLocaleString()} referrers`, `显示 ${items.length.toLocaleString(language)} 个引荐来源，共 ${totalCount.toLocaleString(language)} 个`)
      : text(`Showing ${items.length.toLocaleString()} of ${totalCount.toLocaleString()}`, `显示 ${items.length.toLocaleString(language)} 项，共 ${totalCount.toLocaleString(language)} 项`)}</RankedListMessage> : null}
  </View> : null;

  return <SafeAreaView style={styles.safe} edges={{ top: 'off', bottom: 'additive', left: 'additive', right: 'additive' }}>
    <RankedList items={items} dimension={dimension} serverUrl={analyticsContext.serverUrl} getLabel={item => item.value} header={header} empty={empty} footer={footer}
      refreshing={refreshing} onRefresh={refresh} onEndReached={loadMore}
      onSelect={value => selectFilters(toggleAnalyticsFilter(analyticsContext.filters, dimension, value))} />
  </SafeAreaView>;
}

const themedStyles = createThemedStyles(colors => ({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { gap: 22, paddingBottom: 18 },
  sectionHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 },
  sectionCopy: { flex: 1, minWidth: 0, gap: 5 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  metric: { color: colors.muted, fontSize: 13, fontWeight: '600', paddingBottom: 3 },
  inlineError: { padding: 14, gap: 6, borderRadius: 16, borderCurve: 'continuous', backgroundColor: colors.dangerSurface },
  inlineErrorText: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  retry: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 18 },
  retryText: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  footer: { minHeight: 70, paddingTop: 20, gap: 4, alignItems: 'center', justifyContent: 'center' },
}));
