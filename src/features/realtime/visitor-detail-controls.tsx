import { BottomSheet, Host, Picker, RNHostView } from '@expo/ui';
import { ChevronLeft, ChevronRight, ListFilter, X } from 'lucide-react-native';
import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { AnalyticsFilter, AnalyticsFilterParameter } from '@/api/rybbit/analytics-context';
import type { AnalyticsDateRange } from '@/api/rybbit/date-range';
import { CustomDateRangeForm, DateRangeSelector } from '@/components/date-range-selector';
import { createThemedStyles } from '@/constants/themed-styles';
import { radii, spacing } from '@/constants/theme';
import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';
import { shiftVisitorRange } from './visitor-detail-presentation';

const dimensions = [
  ['pathname', 'Page path', '页面路径'],
  ['entry_page', 'Landing page', '入口页'],
  ['exit_page', 'Exit page', '退出页'],
  ['page_title', 'Page title', '页面标题'],
  ['querystring', 'Query string', '查询参数'],
  ['hostname', 'Hostname', '主机名'],
  ['event_name', 'Event name', '事件名称'],
  ['country', 'Country code', '国家或地区代码'],
  ['region', 'Region', '区域'],
  ['city', 'City', '城市'],
  ['language', 'Language code', '语言代码'],
  ['device_type', 'Device type', '设备类型'],
  ['browser', 'Browser', '浏览器'],
  ['browser_version', 'Browser version', '浏览器版本'],
  ['operating_system', 'OS', '操作系统'],
  ['operating_system_version', 'OS version', '操作系统版本'],
  ['dimensions', 'Screen dimensions', '屏幕分辨率'],
  ['tag', 'Tag', '标签'],
  ['referrer', 'Referrer', '引荐来源'],
  ['channel', 'Channel', '渠道'],
  ['utm_source', 'UTM source', 'UTM 来源'],
  ['utm_medium', 'UTM medium', 'UTM 媒介'],
  ['utm_campaign', 'UTM campaign', 'UTM 广告系列'],
  ['utm_content', 'UTM content', 'UTM 内容'],
  ['utm_term', 'UTM term', 'UTM 字词'],
] as const satisfies readonly (readonly [AnalyticsFilterParameter, string, string])[];

type Dimension = (typeof dimensions)[number][0];

export function VisitorAction({ label, icon, onPress, showLabel = true, disabled = false, primary = false, destructive = false }: {
  label: string;
  icon?: ReactNode;
  onPress: () => void;
  showLabel?: boolean;
  disabled?: boolean;
  primary?: boolean;
  destructive?: boolean;
}) {
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    accessibilityState={{ disabled }} onPress={onPress}
    style={({ pressed }) => [styles.action, showLabel && styles.textAction, primary && styles.primary, destructive && styles.destructive, (pressed || disabled) && styles.dimmed]}>
    {icon}
    {showLabel ? <Text style={[styles.actionLabel, primary && styles.primaryLabel, destructive && styles.destructiveLabel]}>{label}</Text> : null}
  </Pressable>;
}

export function VisitorSheet({ title, onDismiss, children }: PropsWithChildren<{ title: string; onDismiss: () => void }>) {
  const { colors, scheme } = useTheme();
  const { text } = useLanguage();
  const styles = themedStyles[scheme];
  const { width } = useWindowDimensions();
  const isIOS = process.env.EXPO_OS === 'ios';
  return <Host colorScheme={scheme} seedColor={colors.accent} style={{ position: 'absolute' }}>
    <BottomSheet isPresented onDismiss={onDismiss} snapPoints={['half', 'full']}
      containerColor={colors.background} contentPadding={spacing.xl}>
      <RNHostView matchContents={!isIOS}>
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
          style={isIOS ? { flex: 1 } : { width: Math.max(1, width - 2 * spacing.xl) }}>
          <View style={styles.sheet}>
            <View style={styles.toolbar}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>{title}</Text>
              <VisitorAction label={text('Close', '关闭')} showLabel={false} onPress={onDismiss}
                icon={<X color={colors.muted} size={20} accessible={false} />} />
            </View>
            {children}
          </View>
        </ScrollView>
      </RNHostView>
    </BottomSheet>
  </Host>;
}

export function VisitorDateFilters({ range, timeZone, filters, onRangeChange, onFiltersChange }: {
  range: AnalyticsDateRange;
  timeZone: string;
  filters: readonly AnalyticsFilter[];
  onRangeChange: (range: AnalyticsDateRange) => void;
  onFiltersChange: (filters: readonly AnalyticsFilter[]) => void;
}) {
  const { colors, scheme } = useTheme();
  const { text } = useLanguage();
  const styles = themedStyles[scheme];
  const [sheet, setSheet] = useState<'date' | 'filter'>();
  const previous = shiftVisitorRange(range, timeZone, -1);
  const next = shiftVisitorRange(range, timeZone, 1);
  const dismiss = () => setSheet(undefined);
  return <View style={styles.controls}>
    <DateRangeSelector value={range} timeZone={timeZone} onCustomRequest={() => setSheet('date')} onChange={onRangeChange}
      leadingControl={<View style={styles.toolbar}>
        <VisitorAction label={text('Previous period', '上一时段')} showLabel={false} disabled={!previous}
          onPress={() => previous && onRangeChange(previous)} icon={<ChevronLeft size={21} color={colors.accent} accessible={false} />} />
        <VisitorAction label={text('Next period', '下一时段')} showLabel={false} disabled={!next}
          onPress={() => next && onRangeChange(next)} icon={<ChevronRight size={21} color={colors.accent} accessible={false} />} />
      </View>} />
    <View style={styles.toolbar}>
      <VisitorAction label={text('Filter', '筛选')} onPress={() => setSheet('filter')}
        icon={<ListFilter size={17} color={colors.accent} accessible={false} />} />
      {range.preset === 'custom' ? <Text selectable style={styles.caption}>{range.startDate} – {range.endDate}</Text> : null}
    </View>
    {filters.length ? <View style={styles.toolbar}>
      {filters.map(filter => {
        const option = dimensions.find(([parameter]) => parameter === filter.parameter);
        const label = `${option ? text(option[1], option[2]) : filter.parameter} · ${filter.value.join(', ')}`;
        return <Pressable key={filter.parameter} accessibilityRole="button"
          accessibilityLabel={text(`Remove filter ${label}`, `移除筛选条件 ${label}`)}
          onPress={() => onFiltersChange(filters.filter(item => item !== filter))} style={[styles.action, styles.textAction]}>
          <Text numberOfLines={2} style={styles.actionLabel}>{label}</Text>
          <X color={colors.accent} size={14} accessible={false} />
        </Pressable>;
      })}
      {filters.length > 1 ? <VisitorAction label={text('Clear filters', '清除筛选')} onPress={() => onFiltersChange([])} /> : null}
    </View> : null}
    {sheet === 'date' ? <VisitorSheet title={text('Custom date range', '自定义日期范围')} onDismiss={dismiss}>
      <CustomDateRangeForm value={range} timeZone={timeZone} onChange={value => { onRangeChange(value); dismiss(); }} />
    </VisitorSheet> : null}
    {sheet === 'filter' ? <VisitorSheet title={text('Filter visits', '筛选访问')} onDismiss={dismiss}>
      <VisitorFilterForm onApply={filter => {
        onFiltersChange([...filters.filter(item => item.parameter !== filter.parameter), filter]);
        dismiss();
      }} />
    </VisitorSheet> : null}
  </View>;
}

function VisitorFilterForm({ onApply }: { onApply: (filter: AnalyticsFilter) => void }) {
  const { colors, scheme } = useTheme();
  const { text } = useLanguage();
  const styles = themedStyles[scheme];
  const [parameter, setParameter] = useState<Dimension>('pathname');
  const [type, setType] = useState<'equals' | 'contains' | 'not_equals' | 'not_contains'>('equals');
  const [value, setValue] = useState('');
  return <View style={styles.controls}>
    <View style={styles.field}>
      <Text style={styles.caption}>{text('Dimension', '维度')}</Text>
      <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accent}>
        <Picker selectedValue={parameter} onValueChange={setParameter}>
          {dimensions.map(([key, english, chinese]) => <Picker.Item key={key} label={text(english, chinese)} value={key} />)}
        </Picker>
      </Host>
    </View>
    <View style={styles.field}>
      <Text style={styles.caption}>{text('Match', '匹配方式')}</Text>
      <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accent}>
        <Picker selectedValue={type} onValueChange={setType}>
          <Picker.Item label={text('Equals', '等于')} value="equals" />
          <Picker.Item label={text('Does not equal', '不等于')} value="not_equals" />
          <Picker.Item label={text('Contains', '包含')} value="contains" />
          <Picker.Item label={text('Does not contain', '不包含')} value="not_contains" />
        </Picker>
      </Host>
    </View>
    <VisitorInput label={text('Filter value', '筛选值')} value={value} onChange={setValue} />
    <VisitorAction label={text('Apply filter', '应用筛选')} primary disabled={!value.trim()}
      onPress={() => onApply({ parameter, type, value: [value.trim()] })} />
  </View>;
}

export function VisitorInput({ label, value, onChange, disabled = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { scheme, colors } = useTheme();
  const styles = themedStyles[scheme];
  return <View style={styles.field}>
    <Text style={styles.caption}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} editable={!disabled}
      autoCapitalize="none" autoCorrect={false} keyboardAppearance={scheme} selectionColor={colors.accent} style={styles.input} />
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  controls: { gap: spacing.md },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  action: { minHeight: 44, minWidth: 44, maxWidth: '100%', alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: spacing.xs, borderRadius: radii.pill, backgroundColor: colors.accentSurface },
  textAction: { paddingHorizontal: spacing.md },
  actionLabel: { color: colors.accent, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  primary: { backgroundColor: colors.accent },
  primaryLabel: { color: colors.onAccent },
  destructive: { backgroundColor: colors.dangerSurface },
  destructiveLabel: { color: colors.danger },
  dimmed: { opacity: 0.48 },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  sheet: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: spacing.lg, paddingBottom: spacing.lg },
  sheetTitle: { color: colors.text, flex: 1, fontSize: 21, fontWeight: '700' },
  field: { gap: spacing.xs },
  input: { minHeight: 46, backgroundColor: colors.surface, color: colors.text, borderRadius: radii.control, borderCurve: 'continuous', paddingHorizontal: spacing.md },
}));
