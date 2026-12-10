import { useLanguage } from '@/stores/language';
import { Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import type { AnalyticsFilter, AnalyticsFilterParameter } from '@/api/rybbit/analytics-context';
import { useTheme } from '@/stores/theme';

const filterLabels: Partial<Record<AnalyticsFilterParameter, readonly [string, string]>> = {
  referrer: ['Source', '来源'],
  browser: ['Browser', '浏览器'],
  channel: ['Channel', '渠道'],
  utm_source: ['UTM source', 'UTM 来源'],
  utm_medium: ['UTM medium', 'UTM 媒介'],
  utm_campaign: ['UTM campaign', 'UTM 营销活动'],
  utm_term: ['UTM term', 'UTM 关键词'],
  utm_content: ['UTM content', 'UTM 内容'],
};

export function AnalyticsFilterBar({ filters = [], onChange }: {
  filters?: readonly AnalyticsFilter[];
  onChange?: (filters: readonly AnalyticsFilter[]) => void;
}) {
  const { text } = useLanguage();
  const { colors } = useTheme();
  if (!filters.length) return null;
  return <View style={{ gap: 8 }}>
    <Text style={{ color: colors.muted, fontSize: 12 }}>{text('Filters · applies to Dashboard and Explore', '筛选条件 · 适用于概览和探索')}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {filters.map((filter, index) => {
        const names = filterLabels[filter.parameter];
        const name = names ? text(...names) : filter.parameter;
        const value = filter.value.join(', ') || text('Empty', '空');
        const label = text(`${name}: ${value}`, `${name}：${value}`);
        return <Pressable key={`${filter.parameter}-${index}`} accessibilityRole="button" accessibilityLabel={text(`Remove filter ${label}`, `移除筛选条件 ${label}`)}
          disabled={!onChange} onPress={() => onChange?.(filters.filter((_, position) => position !== index))}
          style={{ minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 16, borderCurve: 'continuous', backgroundColor: colors.accentSurface }}>
          <Text numberOfLines={2} style={{ flexShrink: 1, color: colors.accent, fontSize: 13 }}>{label}</Text>
          <X size={14} color={colors.accent} accessible={false} />
        </Pressable>;
      })}
      <Pressable accessibilityRole="button" accessibilityLabel={text('Clear all filters', '清除所有筛选条件')} disabled={!onChange} onPress={() => onChange?.([])}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
        <Text style={{ color: colors.accent, fontSize: 13 }}>{text('Clear all', '全部清除')}</Text>
      </Pressable>
    </View>
  </View>;
}
