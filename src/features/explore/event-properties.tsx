import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import type { AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { getEventProperties, type EventProperty } from '@/api/rybbit/explore-charts';
import { createThemedStyles } from '@/constants/themed-styles';
import { localizeError } from '@/localization/errors';
import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';
import { useChartResource } from './use-chart-resource';

type PropertyGroup = { key: string; total: number; values: EventProperty[] };

function groupProperties(rows: readonly EventProperty[]) {
  const groups = new Map<string, PropertyGroup>();
  for (const row of rows) {
    let group = groups.get(row.propertyKey);
    if (!group) {
      group = { key: row.propertyKey, total: 0, values: [] };
      groups.set(row.propertyKey, group);
    }
    group.total += row.count;
    group.values.push(row);
  }
  for (const group of groups.values()) group.values.sort((a, b) => b.count - a.count);
  return [...groups.values()].sort((a, b) => b.total - a.total);
}

export function useEventDisclosure(context: AnalyticsQueryContext, load = getEventProperties) {
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(current => current + 1), []);
  return {
    context, load, expandedEvent, revision, refresh,
    close: () => setExpandedEvent(null),
    toggle: (eventName: string) => setExpandedEvent(current => current === eventName ? null : eventName),
  };
}

export type EventDisclosure = ReturnType<typeof useEventDisclosure>;

export function EventProperties({ context, eventName, load }: {
  context: AnalyticsQueryContext;
  eventName: string;
  load: typeof getEventProperties;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const loader = useCallback((signal: AbortSignal) => load(context, eventName, signal), [context, eventName, load]);
  const resource = useChartResource(loader);
  const groups = resource.data ? groupProperties(resource.data) : [];
  const percentage = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 });

  if (resource.loading) return <View style={[styles.panel, styles.status]}>
    <ActivityIndicator color={colors.accent} accessible={false} />
    <Text accessibilityLiveRegion="polite" style={styles.secondary}>{text('Loading event properties…', '正在加载事件属性…')}</Text>
  </View>;

  if (resource.error) return <View style={[styles.panel, styles.status, styles.message]}>
    <Text selectable accessibilityRole="alert" style={styles.secondary}>{localizeError(resource.error, language)}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={text('Retry event properties', '重试加载事件属性')}
      onPress={resource.reload} style={styles.retry}>
      <Text style={styles.retryLabel}>{text('Try again', '重试')}</Text>
    </Pressable>
  </View>;

  if (!groups.length) return <View style={[styles.panel, styles.status]}>
    <Text accessibilityLiveRegion="polite" style={styles.secondary}>{text('No properties for this event in the selected range.', '此日期范围内，该事件暂无属性。')}</Text>
  </View>;

  return <View style={styles.panel}>
    <View style={[styles.row, styles.columns]}>
      <Text style={[styles.secondary, styles.value]}>{text('Event properties', '事件属性')}</Text>
      <Text style={[styles.secondary, styles.count]}>{text('Count', '次数')}</Text>
      <Text style={[styles.secondary, styles.share]}>{text('Share', '占比')}</Text>
    </View>
    <ScrollView nestedScrollEnabled style={styles.scroll} contentContainerStyle={styles.groups}>
      {groups.map(group => <View key={group.key} style={styles.group}>
        <Text accessibilityRole="header" selectable style={styles.groupTitle}>{group.key || text('(Empty property name)', '（空属性名）')}</Text>
        {/* Each property's share is based on its returned values, as in the web dashboard. */}
        {group.values.map((row, index) => {
          const share = group.total ? row.count / group.total : 0;
          return <View key={index} style={[styles.row, styles.property]}>
            <View accessible={false} pointerEvents="none" style={[styles.fill, { width: `${share * 100}%` }]} />
            <Text selectable style={[styles.propertyText, styles.value]}>{row.propertyValue || text('(Empty)', '（空值）')}</Text>
            <Text selectable style={[styles.propertyText, styles.count]}>{row.count.toLocaleString(language)}</Text>
            <Text selectable style={[styles.secondary, styles.share]}>{percentage.format(share)}</Text>
          </View>;
        })}
      </View>)}
    </ScrollView>
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  panel: { marginTop: 4, backgroundColor: colors.secondarySurface, borderRadius: 10, borderCurve: 'continuous' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  message: { flexDirection: 'column', alignItems: 'flex-start', paddingBottom: 0 },
  retry: { minHeight: 44, justifyContent: 'center' },
  retryLabel: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  scroll: { flexGrow: 0, maxHeight: 320 },
  groups: { padding: 8, paddingTop: 0, gap: 12 },
  group: { gap: 4 },
  groupTitle: { paddingHorizontal: 4, color: colors.text, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  columns: { paddingHorizontal: 12, paddingVertical: 8 },
  value: { flex: 1, minWidth: 50 },
  count: { minWidth: 46, textAlign: 'right', fontVariant: ['tabular-nums'] },
  share: { minWidth: 46, textAlign: 'right', fontVariant: ['tabular-nums'] },
  property: { minHeight: 32, paddingVertical: 5, backgroundColor: colors.surface, overflow: 'hidden', borderRadius: 5 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.accentSurface },
  propertyText: { color: colors.text, fontSize: 13, lineHeight: 18 },
  secondary: { color: colors.muted, fontSize: 12, lineHeight: 18, flexShrink: 1 },
}));
