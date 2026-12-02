import { useLanguage } from '@/stores/language';
import { Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import type { AnalyticsFilter } from '@/api/rybbit/analytics-context';
import { useTheme } from '@/stores/theme';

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
        const name = filter.parameter === 'referrer' ? text('Source', '来源') : filter.parameter === 'browser' ? text('Browser', '浏览器') : filter.parameter;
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
