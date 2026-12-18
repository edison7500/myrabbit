import { useLanguage, type Language } from '@/stores/language';
import { localizeError } from '@/localization/errors';
import { formatMetricValue, metricLabelsZh } from '@/features/metrics/metric-format';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Host, Picker } from '@expo/ui';
import { ChartNoAxesColumn, ChevronDown, ChevronRight, FileText, Globe, Laptop, MousePointerClick } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useCallback, useImperativeHandle, useMemo, useState, type ReactNode, type Ref } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { analyticsQueryIdentity, type AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import {
  getCompleteRanking, getExploreRanking, getWeeklyTrend, type Ranking, weeklyHeatmap, weeklyMetrics,
  type getEventProperties, type HourlyPoint, type RankingKind, type RankingItem, type WeeklyMetric,
} from '@/api/rybbit/explore-charts';
import { ConnectionError } from '@/api/rybbit/request';
import { getTechnologyDetails, type TechnologyDetailKind } from '@/api/rybbit/technology-details';
import { SectionHeading, Surface } from '@/components/analytics-ui';
import { AnalyticsItemIcon } from '@/components/analytics-item-icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import type { ScreenSection } from '@/components/screen';

import { countryFlag } from '@/features/realtime/session-presentation';
import { canPlotCountry, CountryMap } from './country-map';
import { EventProperties, useEventDisclosure, type EventDisclosure } from './event-properties';
import { useChartResource } from './use-chart-resource';

export type ExploreChartsHandle = { refresh: () => Promise<unknown> };
export type RankingTab = RankingKind | 'map';
type Choice = { value: RankingTab; label: string; labelZh: string };
const content: Choice[] = [
  { value: 'pathname', label: 'Pages', labelZh: '页面' }, { value: 'page_title', label: 'Titles', labelZh: '页面标题' },
  { value: 'entry_page', label: 'Entries', labelZh: '入口页' }, { value: 'exit_page', label: 'Exits', labelZh: '退出页' },
  { value: 'hostname', label: 'Hostnames', labelZh: '主机名' },
];
const devices: Choice[] = [
  { value: 'browser', label: 'Browsers', labelZh: '浏览器' }, { value: 'device_type', label: 'Devices', labelZh: '设备' },
  { value: 'operating_system', label: 'Operating Systems', labelZh: '操作系统' }, { value: 'dimensions', label: 'Screen Dimensions', labelZh: '屏幕尺寸' },
];
const locations: Choice[] = [
  { value: 'country', label: 'Countries', labelZh: '国家或地区' }, { value: 'region', label: 'Regions', labelZh: '地区' }, { value: 'city', label: 'Cities', labelZh: '城市' },
  { value: 'language', label: 'Languages', labelZh: '语言' }, { value: 'map', label: 'Map', labelZh: '地图' },
  { value: 'timezone', label: 'Timezones', labelZh: '时区' },
];
const events: Choice[] = [
  { value: 'custom', label: 'Custom Events', labelZh: '自定义事件' }, { value: 'outbound', label: 'Outbound', labelZh: '出站链接' },
  { value: 'button_click', label: 'Buttons', labelZh: '按钮点击' }, { value: 'form_submit', label: 'Forms', labelZh: '表单提交' }, { value: 'copy', label: 'Copies', labelZh: '复制' },
];
export const rankingSections = {
  content: { title: 'Content', titleZh: '内容', Icon: FileText, choices: content, eventCounts: false },
  technology: { title: 'Technology', titleZh: '技术', Icon: Laptop, choices: devices, eventCounts: false },
  locations: { title: 'Locations', titleZh: '地理位置', Icon: Globe, choices: locations, eventCounts: false },
  events: { title: 'Events', titleZh: '事件', Icon: MousePointerClick, choices: events, eventCounts: true },
};
export type RankingSection = keyof typeof rankingSections;
const dayNames = {
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  'zh-Hans': ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
};
const displayNames = typeof Intl.DisplayNames === 'function' ? {
  en: { country: new Intl.DisplayNames('en', { type: 'region' }), language: new Intl.DisplayNames('en', { type: 'language' }) },
  'zh-Hans': { country: new Intl.DisplayNames('zh-Hans', { type: 'region' }), language: new Intl.DisplayNames('zh-Hans', { type: 'language' }) },
} : null;

export function rankingLabel(value: string, kind: RankingKind, language: Language = 'en') {
  if (content.some(choice => choice.value === kind)) return kind === 'hostname' ? value : value || (language === 'zh-Hans' ? '其他' : 'Other');
  if (!value || value === '-') return language === 'zh-Hans' ? '未知' : 'Unknown';
  try {
    if (kind === 'country' && countryFlag(value)) return displayNames?.[language].country.of(value.toUpperCase()) || value;
    if (kind === 'language') return displayNames?.[language].language.of(value) || value;
  } catch { /* Preserve unrecognized self-hosted values. */ }
  return value;
}

export function ExploreCharts({ context, ref, loadRanking = getExploreRanking, loadWeekly = getWeeklyTrend, loadEventProperties, loadTechnologyDetails, children, onBrowserSelect }: {
  context: AnalyticsQueryContext; ref?: Ref<ExploreChartsHandle>;
  onBrowserSelect?: (value: string) => void;
  loadRanking?: typeof getExploreRanking; loadWeekly?: typeof getWeeklyTrend;
  loadEventProperties?: typeof getEventProperties;
  loadTechnologyDetails?: typeof getTechnologyDetails;
  children?: (sections: ScreenSection[]) => ReactNode;
}) {
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const contentChart = useRankingSection('content', context, loadRanking);
  const technologyDisclosure = useTechnologyDisclosure(context, loadTechnologyDetails);
  const deviceChart = useRankingSection('technology', context, loadRanking, { onBrowserSelect, technologyDisclosure });
  const locationChart = useRankingSection('locations', context, loadRanking);
  const eventDisclosure = useEventDisclosure(context, loadEventProperties);
  const eventChart = useRankingSection('events', context, loadRanking, { eventDisclosure });
  const weeklyChart = useWeeklySection(context, loadWeekly);
  const { reload: reloadDevices } = deviceChart;
  const { reload: reloadLocations } = locationChart;
  const { reload: reloadEvents } = eventChart;
  const { reload: reloadWeekly } = weeklyChart;
  const { reload: reloadContent } = contentChart;
  const { refresh: refreshEventProperties } = eventDisclosure;
  const { refresh: refreshTechnologyVersions } = technologyDisclosure;
  useImperativeHandle(ref, () => ({ refresh: () => {
    refreshEventProperties();
    refreshTechnologyVersions();
    return Promise.allSettled([reloadContent(), reloadDevices(), reloadLocations(), reloadEvents(), reloadWeekly()]);
  } }), [refreshEventProperties, refreshTechnologyVersions, reloadContent, reloadDevices, reloadLocations, reloadEvents, reloadWeekly]);
  const sections = [contentChart.section, deviceChart.section, locationChart.section, eventChart.section, weeklyChart.section];
  return children ? children(sections) : <View style={styles.sections}>{sections.map(section => <View key={section.key} style={styles.section}>{section.header}{section.content}</View>)}</View>;
}

export function ChartStatus({ title, loading, error, empty, children, onRetry }: {
  title: string; loading: boolean; error: string; empty: boolean; children?: ReactNode; onRetry: () => void;
}) {
  const { scheme } = useTheme();
  const { language, text } = useLanguage();
  const styles = themedStyles[scheme];
  return <>
    {loading && empty ? <LoadingSkeleton variant="list" label={text(`Loading ${title.toLowerCase()}`, `正在加载${title}`)} /> : null}
    {error ? <View style={styles.state}><Text accessibilityRole="alert" style={styles.secondary}>{localizeError(error, language)}</Text>
      {!empty ? <Text style={styles.secondary}>{text('Showing the last successful update.', '当前显示上次成功更新的数据。')}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={text(`Retry ${title}`, `重试加载${title}`)} onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>{text('Try again', '重试')}</Text></Pressable>
    </View> : null}
    {!loading && !error && empty ? <Text style={styles.stateText}>{text(`No ${title.toLowerCase()} data for this range.`, `此日期范围内暂无${title}数据。`)}</Text> : null}
    {children}
  </>;
}

// Map is a presentation of the country ranking, never a server parameter.
export function useRankingView(section: RankingSection, context: AnalyticsQueryContext, load: typeof getExploreRanking,
  detail = false, initialTab?: RankingTab) {
  const options = rankingSections[section].choices;
  const [tab, setTab] = useState(options.find(choice => choice.value === initialTab)?.value ?? options[0].value);
  const [mapAvailable, setMapAvailable] = useState(false);
  const kind = tab === 'map' ? 'country' : tab;
  const resourceKey = useMemo(() => ({ context, kind }), [context, kind]);
  const loader = useCallback(async (signal: AbortSignal) => {
    try {
      const result = detail ? await getCompleteRanking(context, kind, signal, load) : await load(context, kind, signal);
      if (!signal.aborted && kind === 'country') setMapAvailable(result.items.some(canPlotCountry));
      return result;
    } catch (error) {
      const transient = error instanceof ConnectionError &&
        (error.code === 'timeout' || error.code === 'unreachable' || (error.code === 'server' && error.status !== 501));
      if (!signal.aborted && kind === 'country' && !transient) setMapAvailable(false);
      throw error;
    }
  }, [context, detail, kind, load]);
  const resource = useChartResource(loader, resourceKey);
  const choices = options.filter(choice => choice.value !== 'map' || mapAvailable);
  const activeTab = tab === 'map' && !mapAvailable ? 'country' : tab;
  const selected = choices.find(choice => choice.value === activeTab)!;
  return { activeTab, setTab, choices, selected, kind, resource };
}

function PaginatedMapPreview({ context, firstPage, load }: {
  context: AnalyticsQueryContext; firstPage: Ranking; load: typeof getExploreRanking;
}) {
  const { text } = useLanguage();
  // Keep the normal preview request small and only fetch remaining pages while the map is open.
  const loader = useCallback((signal: AbortSignal) => getCompleteRanking(context, 'country', signal,
    (query, kind, signal, page) => page === 1 ? Promise.resolve(firstPage) : load(query, kind, signal, page)),
  [context, firstPage, load]);
  const resource = useChartResource(loader);
  return <ChartStatus title={text('Map', '地图')} loading={resource.loading} error={resource.error}
    empty={!resource.data} onRetry={resource.reload}>
    {resource.data ? <CountryMap items={resource.data.items} label={rankingLabel} /> : null}
  </ChartStatus>;
}

function useRankingSection(section: RankingSection, context: AnalyticsQueryContext, load: typeof getExploreRanking,
  { onBrowserSelect, eventDisclosure, technologyDisclosure }: {
    onBrowserSelect?: (value: string) => void; eventDisclosure?: EventDisclosure; technologyDisclosure?: TechnologyDisclosure;
  } = {}) {
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const router = useRouter();
  const { language, text } = useLanguage();
  const { title, titleZh, Icon, eventCounts } = rankingSections[section];
  const sectionLabel = text(title, titleZh);
  const { activeTab, setTab, choices, selected, kind, resource } = useRankingView(section, context, load);
  const items = resource.data?.items ?? [];
  const visible = items.slice(0, 5);
  const maximum = Math.max(1, ...items.map(item => item.count));
  const selectedLabel = text(selected.label, selected.labelZh);
  const map = activeTab === 'map' && resource.data;
  const preview = map ? (
    map.nextPage === null
      ? <CountryMap items={map.items} label={rankingLabel} />
      : <PaginatedMapPreview context={context} load={load} firstPage={map} />
  ) : null;
  const header = <SectionHeading title={sectionLabel} icon={Icon} accessibilityLabel={text(`See all ${sectionLabel}`, `查看全部${sectionLabel}`)}
    onPress={() => router.push({ pathname: '/explore/[section]', params: { section, kind: activeTab } })} />;
  const content = <Surface style={styles.card}>
      <ScrollView horizontal accessibilityRole="tablist" showsHorizontalScrollIndicator={false} contentContainerStyle={section === 'locations' ? styles.locationTabs : styles.tabs}>
        {choices.map(choice => <Pressable key={choice.value} accessibilityRole="tab" accessibilityLabel={text(`${sectionLabel}: ${choice.label}`, `${sectionLabel}：${choice.labelZh}`)}
          accessibilityState={{ selected: choice.value === activeTab }} aria-selected={choice.value === activeTab}
          onPress={() => {
            if (choice.value !== activeTab) {
              eventDisclosure?.close();
              technologyDisclosure?.close();
            }
            setTab(choice.value);
          }}
          style={[styles.tab, choice.value === activeTab && styles.selectedTab]}>
          <Text style={[styles.tabText, choice.value === activeTab && styles.selectedTabText]}>{text(choice.label, choice.labelZh)}</Text>
        </Pressable>)}
      </ScrollView>
      {activeTab !== 'map' ? <View style={styles.columnHeading}><Text style={styles.secondary}>{selectedLabel}</Text><Text style={styles.secondary}>{eventCounts ? text('Count', '次数') : text('Sessions', '会话数')}</Text></View> : null}
      <ChartStatus title={selectedLabel} loading={resource.loading} error={resource.error} empty={items.length === 0} onRetry={resource.reload}>
        {preview ?? visible.map(item => <RankingBar key={item.value} item={item} kind={kind} maximum={maximum} firstPercentage={items[0]?.percentage}
          eventCounts={eventCounts} onSelect={kind === 'browser' ? onBrowserSelect : undefined}
          eventDisclosure={eventDisclosure} technologyDisclosure={technologyDisclosure} />)}
        {!preview && items.length ? <Text style={styles.caption}>{text(
          `Showing ${visible.length} of ${resource.data!.totalCount.toLocaleString()}`,
          `显示 ${visible.length} 项，共 ${resource.data!.totalCount.toLocaleString(language)} 项`,
        )}{resource.loading ? text(' · Updating…', ' · 正在更新…') : ''}</Text> : null}
      </ChartStatus>
    </Surface>;
  return { section: { key: title, header, content }, reload: resource.reload };
}

export function useTechnologyDisclosure(context: AnalyticsQueryContext, load = getTechnologyDetails) {
  const scope = analyticsQueryIdentity(context, 'technology versions');
  const [expanded, setExpanded] = useState(() => ({ scope, values: new Set<string>() }));
  const [revision, setRevision] = useState(0);
  if (expanded.scope !== scope) setExpanded({ scope, values: new Set() });
  const refresh = useCallback(() => setRevision(current => current + 1), []);
  return {
    context, load, expanded: expanded.values, revision, refresh,
    close: () => setExpanded({ scope, values: new Set() }),
    toggle: (value: string) => setExpanded(previous => {
      const values = new Set(previous.values);
      if (values.has(value)) values.delete(value);
      else values.add(value);
      return { scope, values };
    }),
  };
}

type TechnologyDisclosure = ReturnType<typeof useTechnologyDisclosure>;

export function RankingBar({ item, kind, maximum, firstPercentage, eventCounts, onSelect, eventDisclosure, technologyDisclosure, iconValue }: {
  item: RankingItem; kind: RankingKind; maximum: number; firstPercentage?: number; eventCounts: boolean;
  onSelect?: (value: string) => void; eventDisclosure?: EventDisclosure; technologyDisclosure?: TechnologyDisclosure;
  iconValue?: string;
}) {
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { language, text } = useLanguage();
  const label = rankingLabel(item.value, kind, language);
  const count = item.count.toLocaleString(language === 'zh-Hans' ? language : undefined);
  const countLabel = eventCounts ? text('events', '次事件') : text('sessions', '次会话');
  const width = item.percentage !== undefined && firstPercentage !== undefined
    ? item.percentage * (firstPercentage ? 100 / firstPercentage : 1)
    : item.count / maximum * 100;
  const flag = kind === 'country' ? countryFlag(item.value) : kind === 'region' || kind === 'city' ? countryFlag(item.value.split('-')[0]) : null;
  const disclosure = kind === 'custom' ? eventDisclosure : undefined;
  const versionKind = kind === 'browser' || kind === 'operating_system' ? kind : null;
  const versions = versionKind ? technologyDisclosure : undefined;
  const versionsExpanded = versions?.expanded.has(item.value) ?? false;
  const eventExpanded = disclosure?.expandedEvent === item.value;
  const toggleVersions = versions ? () => versions.toggle(item.value) : undefined;
  const splitActions = !!(toggleVersions && onSelect);
  const rowExpanded = disclosure ? eventExpanded : !splitActions && versions ? versionsExpanded : undefined;
  const onPress = disclosure ? () => disclosure.toggle(item.value) : onSelect ? () => onSelect(item.value) : toggleVersions;
  const accessibilityHint = disclosure ? text('Show or hide event properties', '展开或收起事件属性')
    : onSelect ? text('Filter analytics by this browser', '按此浏览器筛选分析数据')
      : versions ? text('Show or hide versions', '展开或收起版本') : undefined;
  const Container = onPress ? Pressable : View;
  const Chevron = eventExpanded || versionsExpanded ? ChevronDown : ChevronRight;
  const fill = <View accessible={false} pointerEvents="none" style={[styles.rankFill, { width: `${Math.min(100, width)}%` }]} />;
  const row = (
    <Container accessible accessibilityRole={onPress ? 'button' : undefined} accessibilityHint={accessibilityHint}
      accessibilityState={rowExpanded === undefined ? undefined : { expanded: rowExpanded }} aria-expanded={rowExpanded} onPress={onPress}
      accessibilityLabel={text(`${label}, ${count} ${countLabel}`, `${label}，${count} ${countLabel}`)} style={splitActions ? styles.rankAction : styles.rank}>
      {splitActions ? null : fill}
      {rowExpanded !== undefined ? <Chevron size={16} color={colors.muted} accessible={false} style={styles.rankChevron} /> : null}
      {kind === 'browser' || kind === 'device_type' || kind === 'operating_system' || kind === 'dimensions'
        ? <AnalyticsItemIcon kind={kind} value={iconValue ?? item.value} /> : null}
      {flag ? <Text accessible={false} style={styles.flag}>{flag}</Text> : null}
      <Text selectable={!onPress} numberOfLines={disclosure || content.some(choice => choice.value === kind) ? 2 : 1} style={styles.rankLabel}>{label}</Text>
      <Text selectable={!onPress} style={styles.rankCount}>{count}</Text>
    </Container>
  );
  return <>
    {splitActions ? <View style={[styles.rank, styles.rankSplit]}>
      {fill}
      <Pressable style={styles.rankToggle} accessibilityRole="button" onPress={toggleVersions}
        accessibilityState={{ expanded: versionsExpanded }} aria-expanded={versionsExpanded}
        accessibilityLabel={versionsExpanded ? text(`Collapse ${label} versions`, `收起 ${label} 的版本`) : text(`Expand ${label} versions`, `展开 ${label} 的版本`)}>
        <Chevron size={16} color={colors.muted} accessible={false} />
      </Pressable>
      {row}
    </View> : row}
    {disclosure && eventExpanded ? <EventProperties key={disclosure.revision} context={disclosure.context} eventName={item.value} load={disclosure.load} /> : null}
    {versions && versionsExpanded && versionKind ? <TechnologyVersions key={versions.revision} kind={versionKind}
      context={versions.context} parent={item.value} label={label} load={versions.load} splitActions={splitActions} /> : null}
  </>;
}

function TechnologyVersions({ context, kind, parent, label, load, splitActions }: {
  context: AnalyticsQueryContext; kind: TechnologyDetailKind; parent: string; label: string;
  load: typeof getTechnologyDetails; splitActions: boolean;
}) {
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { language, text } = useLanguage();
  const loader = useCallback((signal: AbortSignal) => load(context, kind, parent, signal), [context, kind, parent, load]);
  const resource = useChartResource(loader);
  const items = resource.data ?? [];
  const maximum = Math.max(1, ...items.map(item => item.count));
  return <View style={[styles.versions, splitActions && styles.versionsSplit]}>
    {resource.loading ? <Text accessibilityLiveRegion="polite" style={styles.secondary}>{text('Loading versions…', '正在加载版本…')}</Text> : null}
    {resource.error ? <View style={styles.versionError}>
      <Text selectable accessibilityRole="alert" style={styles.secondary}>{localizeError(resource.error, language)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={text(`Retry versions of ${label}`, `重试加载 ${label} 的版本`)} onPress={resource.reload} style={styles.retry}>
        <Text style={styles.retryText}>{text('Try again', '重试')}</Text>
      </Pressable>
    </View> : null}
    {!resource.loading && !resource.error && !items.length ? <Text style={styles.secondary}>{text('No version data for this range.', '此日期范围内暂无版本数据。')}</Text> : null}
    {items.map(item => <RankingBar key={item.value} item={{ ...item, value: item.value.trim() || parent }} iconValue={parent}
      kind={kind} maximum={maximum} firstPercentage={items[0]?.percentage} eventCounts={false} />)}
  </View>;
}

function useWeeklySection(context: AnalyticsQueryContext, load: typeof getWeeklyTrend) {
  const { text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [metric, setMetric] = useState<WeeklyMetric>('users');
  const loader = useCallback((signal: AbortSignal) => load(context, signal), [context, load]);
  const resource = useChartResource(loader);
  const header = <SectionHeading title={text('Weekly Trends', '周趋势')} icon={ChartNoAxesColumn} />;
  const content = <Surface style={styles.card}>
      <View accessibilityLabel={text('Weekly trend metric', '周趋势指标')} style={styles.picker}>
        <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accent} style={{ flex: 1 }}>
          <Picker selectedValue={metric} onValueChange={setMetric}>
            {(Object.keys(weeklyMetrics) as WeeklyMetric[]).map(value => <Picker.Item key={value} value={value} label={text(weeklyMetrics[value], value === 'users' ? '独立访客' : metricLabelsZh[value])} />)}
          </Picker>
        </Host>
      </View>
      <Text style={styles.secondary}>{text(`Average per hourly bucket · ${context.timeZone}`, `按小时计算的平均值 · ${context.timeZone}`)}</Text>
      <ChartStatus title={text('weekly trends', '周趋势')} loading={resource.loading} error={resource.error} empty={!resource.data?.length} onRetry={resource.reload}>
        {resource.data?.length ? <WeeklyHeatmap key={metric} points={resource.data} metric={metric} /> : null}
      </ChartStatus>
    </Surface>;
  return { section: { key: 'weekly', header, content }, reload: resource.reload, loading: resource.loading };
}

function metricValue(value: number, metric: WeeklyMetric, language: Language) {
  if (metric === 'bounce_rate') return `${value.toFixed(1)}%`;
  if (metric === 'session_duration') return formatMetricValue(value, metric, language);
  return value.toLocaleString(language === 'zh-Hans' ? language : undefined, { maximumFractionDigits: 1 });
}

export function WeeklyHeatmap({ points, metric }: { points: HourlyPoint[]; metric: WeeklyMetric }) {
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { language, text } = useLanguage();
  const days = dayNames[language];
  const metricLabel = text(weeklyMetrics[metric], metric === 'users' ? '独立访客' : metricLabelsZh[metric]);
  function describeValue(value: number | null) {
    if (value === null) return text('No hourly bucket', '此时段暂无数据');
    const formatted = metricValue(value, metric, language);
    return text(`${formatted} ${metricLabel}`, `${metricLabel} ${formatted}`);
  }
  const grid = weeklyHeatmap(points, metric);
  const [selection, setSelection] = useState<{ day: number; hour: number } | null>(null);
  const maximum = Math.max(0, ...grid.flat().map(value => value ?? 0));
  const available = grid.some(day => day.some(value => value !== null));
  const selected = selection ? grid[selection.day][selection.hour] : null;
  return <View style={styles.heatmap}>
    {!available ? <Text style={styles.stateText}>{text(`This server did not return ${metricLabel.toLowerCase()} for hourly buckets.`, `服务器未提供按小时统计的${metricLabel}数据。`)}</Text> : null}
    <View style={styles.heatRow}><View style={styles.hourLabel} />{days.map(day => <Text key={day} style={styles.dayLabel}>{day}</Text>)}</View>
    {Array.from({ length: 24 }, (_, hour) => <View key={hour} style={styles.heatRow}>
      <Text style={styles.hourLabel}>{hour % 2 === 1 ? text(`${hour % 12 || 12}${hour < 12 ? 'a' : 'p'}`, `${hour}时`) : ''}</Text>
      {grid.map((day, d) => {
        const value = day[hour];
        const label = `${days[d]} ${String(hour).padStart(2, '0')}:00${text(', ', '，')}${describeValue(value)}`;
        return <Pressable key={d} accessibilityRole="button" accessibilityLabel={label}
          onPress={() => setSelection({ day: d, hour })} style={[styles.heatCell, selection?.day === d && selection.hour === hour && styles.selectedCell]}>
          {value !== null && value > 0 ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.heatFill, { opacity: 0.15 + value / maximum * 0.85 }]} /> : null}
        </Pressable>;
      })}
    </View>)}
    <Text accessibilityLiveRegion="polite" style={styles.selection}>{selection ? `${days[selection.day]} ${String(selection.hour).padStart(2, '0')}:00 · ${describeValue(selected)}` : text('Tap a cell to inspect its hourly average', '轻点方格查看该时段的平均值')}</Text>
    <View style={styles.scale}><Text style={styles.secondary}>{text('Less', '少')}</Text>{[0.15, 0.35, 0.55, 0.75, 1].map(opacity => <View key={opacity} style={[styles.scaleCell, { opacity }]} />)}<Text style={styles.secondary}>{text('More', '多')}</Text></View>
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  sections: { gap: 28 }, section: { gap: 12 },
  card: { gap: 12 },
  locationTabs: { gap: 12 },
  tabs: { gap: 20 }, tab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  selectedTab: { borderColor: colors.accent }, tabText: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  selectedTabText: { color: colors.accent, fontWeight: '600' },
  columnHeading: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4 },
  secondary: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  rank: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 6, overflow: 'hidden', borderRadius: 8, borderCurve: 'continuous' },
  rankFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.accentSurface, borderRadius: 6 },
  rankChevron: { position: 'relative' },
  rankSplit: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  rankToggle: { width: 44, minHeight: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  rankAction: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 10, paddingVertical: 6 },
  versions: { marginStart: 26, marginTop: 4, gap: 4 },
  versionsSplit: { marginStart: 34 },
  versionError: { gap: 4, paddingTop: 4 },
  rankLabel: { flex: 1, minWidth: 0, color: colors.text, fontSize: 14, lineHeight: 20 },
  rankCount: { color: colors.text, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  flag: { fontSize: 18 }, caption: { color: colors.muted, fontSize: 11, paddingTop: 4 },
  state: { gap: 6, paddingVertical: 12 }, stateText: { color: colors.muted, fontSize: 13, lineHeight: 20, paddingVertical: 18 },
  retry: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }, retryText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  picker: { alignSelf: 'flex-end', width: 210, backgroundColor: colors.accentSurface, borderRadius: 12 },
  heatmap: { gap: 4 }, heatRow: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  hourLabel: { width: 28, color: colors.muted, fontSize: 10, textAlign: 'right', paddingRight: 4 },
  dayLabel: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 11, paddingVertical: 4 },
  heatCell: { flex: 1, height: 18, backgroundColor: colors.secondarySurface, borderRadius: 3, overflow: 'hidden' },
  selectedCell: { borderWidth: 1.5, borderColor: colors.text }, heatFill: { backgroundColor: colors.accent, borderRadius: 3 },
  selection: { minHeight: 36, color: colors.muted, fontSize: 12, lineHeight: 18, paddingTop: 8 },
  scale: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 5 },
  scaleCell: { width: 12, height: 12, backgroundColor: colors.accent, borderRadius: 2 },
}));
