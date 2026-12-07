import { useLanguage } from '@/stores/language';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Redirect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { analyticsQueryIdentity, type AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { getCompleteRanking, getExploreRanking, type getEventProperties, type RankingKind } from '@/api/rybbit/explore-charts';
import type { getTechnologyDetails } from '@/api/rybbit/technology-details';
import { AnalyticsControls } from '@/components/analytics-controls';

import { siteHeading } from '@/features/overview/overview-state';
import { toggleAnalyticsFilter } from './analytics-filters';
import { useSession } from '@/stores/session';
import { ChartStatus, RankingBar, rankingSections, useTechnologyDisclosure, type RankingSection } from './explore-charts';
import { useEventDisclosure } from './event-properties';
import { useChartResource } from './use-chart-resource';

type Props = {
  section: RankingSection;
  kind?: RankingKind;
  loadRanking?: typeof getExploreRanking;
  loadEventProperties?: typeof getEventProperties;
  loadTechnologyDetails?: typeof getTechnologyDetails;
};

export default function ChartDetailScreen(props: Props) {
  const { analyticsContext } = useSession();
  if (!analyticsContext) return <Redirect href="/" />;
  const key = analyticsQueryIdentity(analyticsContext, props.section, { kind: props.kind ?? '' });
  return <RankingDetail key={key} context={analyticsContext} section={props.section} initialKind={props.kind}
    load={props.loadRanking ?? getExploreRanking} loadEventProperties={props.loadEventProperties} loadTechnologyDetails={props.loadTechnologyDetails} />;
}

function DetailControls() {
  const { text } = useLanguage();
  const { site, dateRange, timeZone, selectDateRange, analyticsContext, selectFilters } = useSession();
  return <AnalyticsControls siteLabel={siteHeading(site, text('Your site analytics.', '站点分析'))} range={dateRange} timeZone={timeZone} filters={analyticsContext?.filters} onFiltersChange={selectFilters} onRangeChange={selectDateRange} />;
}

function RankingDetail({ context, section, initialKind, load, loadEventProperties, loadTechnologyDetails }: {
  context: AnalyticsQueryContext; section: RankingSection; initialKind?: RankingKind; load: typeof getExploreRanking;
  loadEventProperties?: typeof getEventProperties; loadTechnologyDetails?: typeof getTechnologyDetails;
}) {
  const { selectFilters } = useSession();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { language, text } = useLanguage();
  const { title, titleZh, choices, eventCounts } = rankingSections[section];
  const [kind, setKind] = useState(choices.find(choice => choice.value === initialKind)?.value ?? choices[0].value);
  const eventDisclosure = useEventDisclosure(context, loadEventProperties);
  const technologyDisclosure = useTechnologyDisclosure(context, loadTechnologyDetails);
  const resourceKey = useMemo(() => ({ context, kind }), [context, kind]);
  const loader = useCallback((signal: AbortSignal) => getCompleteRanking(context, kind, signal, load), [context, kind, load]);
  const resource = useChartResource(loader, resourceKey);
  const items = resource.data?.items ?? [];
  const maximum = items.reduce((max, item) => Math.max(max, item.count), 1);
  const selected = choices.find(choice => choice.value === kind)!;
  const selectedLabel = text(selected.label, selected.labelZh);
  const header = <View style={styles.header}>
    <DetailControls />
    <ScrollView horizontal accessibilityRole="tablist" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
      {choices.map(choice => <Pressable key={choice.value} accessibilityRole="tab" accessibilityLabel={text(`${title}: ${choice.label}`, `${titleZh}：${choice.labelZh}`)}
        accessibilityState={{ selected: choice.value === kind }} aria-selected={choice.value === kind}
        onPress={() => {
          if (choice.value !== kind) {
            eventDisclosure.close();
            technologyDisclosure.close();
          }
          setKind(choice.value);
        }} style={[styles.tab, choice.value === kind && styles.selectedTab]}>
        <Text style={[styles.tabText, choice.value === kind && styles.selectedTabText]}>{text(choice.label, choice.labelZh)}</Text>
      </Pressable>)}
    </ScrollView>
    <View style={styles.columns}><Text style={styles.secondary}>{selectedLabel}</Text><Text style={styles.secondary}>{eventCounts ? text('Count', '次数') : text('Sessions', '会话数')}</Text></View>
    <ChartStatus title={selectedLabel} loading={resource.loading} error={resource.error} empty={!items.length} onRetry={resource.reload} />
  </View>;
  return <SafeAreaView style={styles.safe} edges={{ top: 'off', bottom: 'additive', left: 'additive', right: 'additive' }}>
    <FlatList data={items} keyExtractor={item => item.value} contentContainerStyle={styles.content}
      renderItem={({ item }) => <RankingBar item={item} kind={kind} maximum={maximum} firstPercentage={items[0]?.percentage} eventCounts={eventCounts}
        onSelect={kind === 'browser' ? value => selectFilters(toggleAnalyticsFilter(context.filters, 'browser', value)) : undefined}
        eventDisclosure={eventDisclosure} technologyDisclosure={section === 'technology' ? technologyDisclosure : undefined} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={header}
      ListFooterComponent={items.length ? <Text style={styles.footer}>{text(
        `Showing ${items.length.toLocaleString()} ${selectedLabel.toLowerCase()}`,
        `显示 ${items.length.toLocaleString(language)} 项${selectedLabel}`,
      )}{resource.loading ? text(' · Updating…', ' · 正在更新…') : ''}</Text> : null}
      refreshing={resource.loading && !!resource.data} onRefresh={() => {
        if (kind === 'custom') eventDisclosure.refresh();
        if (section === 'technology') technologyDisclosure.refresh();
        return resource.reload();
      }}
      alwaysBounceVertical contentInsetAdjustmentBehavior="automatic" />
  </SafeAreaView>;
}

const themedStyles = createThemedStyles(colors => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center', padding: 20, paddingBottom: 36 },
  header: { gap: 16, paddingBottom: 12 },
  tabs: { gap: 20 }, tab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  selectedTab: { borderColor: colors.accent }, tabText: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  selectedTabText: { color: colors.text, fontWeight: '600' },
  columns: { flexDirection: 'row', justifyContent: 'space-between' },
  secondary: { color: colors.muted, fontSize: 13 },
  separator: { height: 10 }, footer: { color: colors.muted, fontSize: 13, paddingVertical: 24, textAlign: 'center' },
}));
