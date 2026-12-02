import { useLanguage } from '@/stores/language';
import { localizedDatePresetLabel, localizedDateRangeLabel } from '@/components/analytics-date-labels';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Host, Picker } from '@expo/ui';
import { CalendarDays } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';

import {
  analyticsDateLabels,
  analyticsDatePresets,
  isValidCustomRange,
  type AnalyticsDateRange,
} from '@/api/rybbit/date-range';

type Props = { value: AnalyticsDateRange; timeZone: string; disabled?: boolean; leadingControl?: ReactNode; navbar?: boolean; onCustomRequest?: () => void; onChange: (range: AnalyticsDateRange) => void };

const compactLabels = {
  ...analyticsDateLabels,
  'last-30-minutes': 'Last 30m',
  'last-24-hours': 'Last 24h',
  'last-7-days': 'Last 7d',
  'last-30-days': 'Last 30d',
  custom: 'Custom',
};

function today(timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function DateRangeSelector({ value, timeZone, disabled = false, leadingControl, navbar = false, onCustomRequest, onChange }: Props) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { fontScale } = useWindowDimensions();
  const [availableWidth, setAvailableWidth] = useState<number>();
  const [customOpen, setCustomOpen] = useState(value.preset === 'custom');
  const selection = customOpen ? 'custom' : value.preset;
  const rangeLabel = localizedDateRangeLabel(value, language);
  const stacked = !navbar && (fontScale > 1.3 || (availableWidth !== undefined && availableWidth < 260));
  const wide = !navbar && availableWidth !== undefined && availableWidth >= 420;

  return <View style={styles.container}
    onLayout={navbar ? undefined : ({ nativeEvent: { layout } }) => setAvailableWidth(layout.width)}>
    <View style={[styles.toolbar, stacked && styles.stackedToolbar]}>
      {leadingControl}
      <View accessibilityLabel={text(`Date range: ${rangeLabel}`, `日期范围：${rangeLabel}`)} style={[styles.selector, wide && styles.wideSelector, navbar && styles.navbarSelector, navbar && process.env.EXPO_OS === 'ios' && { backgroundColor: 'transparent', minHeight: 44 }]}>
        <CalendarDays size={17} color={colors.accent} accessible={false} />
        <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accent} style={styles.host}>
          <Picker selectedValue={selection} enabled={!disabled} onValueChange={(preset: AnalyticsDateRange['preset']) => {
            if (preset === 'custom') { if (onCustomRequest) onCustomRequest(); else setCustomOpen(true); }
            else {
              setCustomOpen(false);
              onChange({ preset });
            }
          }}>
            {analyticsDatePresets.map(preset => <Picker.Item key={preset} label={language === 'zh-Hans' ? localizedDatePresetLabel(preset, language) : compactLabels[preset]} value={preset} />)}
            <Picker.Item label={language === 'zh-Hans' ? localizedDatePresetLabel('custom', language) : compactLabels.custom} value="custom" />
          </Picker>
        </Host>
      </View>
    </View>
    {customOpen && !onCustomRequest ? <CustomDateRangeForm value={value} timeZone={timeZone} disabled={disabled} onChange={onChange} /> : null}
  </View>;
}

export function CustomDateRangeForm({ value, timeZone, disabled = false, onChange }: Pick<Props, 'value' | 'timeZone' | 'disabled' | 'onChange'>) {
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { text } = useLanguage();
  const { fontScale } = useWindowDimensions();
  const [startDate, setStartDate] = useState(value.preset === 'custom' ? value.startDate : today(timeZone));
  const [endDate, setEndDate] = useState(value.preset === 'custom' ? value.endDate : today(timeZone));
  const valid = isValidCustomRange(startDate, endDate);
  const fieldStyle = [styles.field, fontScale > 1.3 && styles.stackedField];
  return <View style={styles.custom}>
      <Text style={styles.help}>{text('Custom dates are inclusive and use your analytics timezone.', '日期范围包含起止日期，并采用分析时区。')}</Text>
      <View style={styles.dateRow}>
        <View style={fieldStyle}><Text style={styles.label}>{text('Start', '开始')}</Text><TextInput accessibilityLabel={text('Start date', '开始日期')} value={startDate}
          onChangeText={setStartDate} editable={!disabled} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted} selectionColor={colors.accent} keyboardAppearance={scheme} autoCapitalize="none" autoCorrect={false} style={styles.input} /></View>
        <View style={fieldStyle}><Text style={styles.label}>{text('End', '结束')}</Text><TextInput accessibilityLabel={text('End date', '结束日期')} value={endDate}
          onChangeText={setEndDate} editable={!disabled} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted} selectionColor={colors.accent} keyboardAppearance={scheme} autoCapitalize="none" autoCorrect={false} style={styles.input} /></View>
      </View>
      {!valid ? <Text accessibilityRole="alert" style={styles.error}>{text('Enter valid dates with the start on or before the end.', '请输入有效日期，开始日期必须早于或等于结束日期。')}</Text> : null}
      <Pressable accessibilityRole="button" disabled={disabled || !valid} onPress={() => onChange({ preset: 'custom', startDate, endDate })}
        style={[styles.apply, (disabled || !valid) && { opacity: 0.4 }]}><Text style={styles.applyText}>{text('Apply range', '应用日期范围')}</Text></Pressable>
    </View>;
}

const themedStyles = createThemedStyles(colors => ({
  container: { alignSelf: 'stretch', gap: 12 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stackedToolbar: { flexDirection: 'column', alignItems: 'stretch' },
  selector: { width: 154, maxWidth: '100%', minHeight: 44, flexDirection: 'row', alignItems: 'center', flexShrink: 0, paddingLeft: 12, backgroundColor: colors.accentSurface, borderRadius: 999 },
  wideSelector: { width: 190 },
  navbarSelector: { width: 136, minHeight: 40, paddingLeft: 8 },
  host: { flex: 1 },
  custom: { backgroundColor: colors.surface, borderRadius: 20, borderCurve: 'continuous', padding: 16, gap: 12 },
  help: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  dateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  field: { flexBasis: 118, flexGrow: 1, flexShrink: 1, maxWidth: '100%', gap: 6 },
  stackedField: { flexBasis: '100%' },
  label: { color: colors.text, fontSize: 13, fontWeight: '600' },
  input: { minHeight: 46, paddingHorizontal: 12, borderRadius: 13, backgroundColor: colors.secondarySurface, color: colors.text, fontSize: 15 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  apply: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: colors.accent },
  applyText: { color: colors.onAccent, fontSize: 15, fontWeight: '600' },
}));
