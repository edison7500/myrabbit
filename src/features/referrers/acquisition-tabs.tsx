import { Host, Picker } from '@expo/ui';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { AcquisitionDimension } from '@/api/rybbit/breakdown';
import { layout, spacing } from '@/constants/theme';
import { createThemedStyles } from '@/constants/themed-styles';
import { useLanguage, type Translate } from '@/stores/language';
import { useTheme } from '@/stores/theme';

export type UtmDimension = Exclude<AcquisitionDimension, 'referrer' | 'channel'>;

const utmLabels = {
  utm_source: ['Source', '来源'],
  utm_medium: ['Medium', '媒介'],
  utm_campaign: ['Campaign', '营销活动'],
  utm_term: ['Term', '关键词'],
  utm_content: ['Content', '内容'],
} as const satisfies Record<UtmDimension, readonly [string, string]>;

const labels = { referrer: ['Referrers', '引荐来源'], channel: ['Channels', '渠道'], ...utmLabels } as const;
const utmDimensions = Object.keys(utmLabels) as UtmDimension[];
const tabs = ['referrer', 'channel', 'utm'] as const;

export function isUtmDimension(value: unknown): value is UtmDimension {
  return typeof value === 'string' && Object.hasOwn(utmLabels, value);
}

export function acquisitionDimensionLabel(dimension: AcquisitionDimension, text: Translate) {
  const [english, chinese] = labels[dimension];
  return text(english, chinese);
}

export function acquisitionScopeLabels(dimension: AcquisitionDimension) {
  const [english, chinese] = labels[dimension];
  return isUtmDimension(dimension) ? [`UTM ${english.toLowerCase()}`, `UTM ${chinese}`] as const
    : [english.toLowerCase(), chinese] as const;
}

export function AcquisitionTabs({ dimension, utmDimension = 'utm_source', onDimensionChange }: {
  dimension: AcquisitionDimension;
  utmDimension?: UtmDimension;
  onDimensionChange: (dimension: AcquisitionDimension) => void;
}) {
  const { text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const activeTab = isUtmDimension(dimension) ? 'utm' : dimension;

  return <View style={styles.controls}>
    <ScrollView horizontal accessibilityRole="tablist" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
      {tabs.map(tab => {
        const selected = tab === activeTab;
        const label = tab === 'utm' ? 'UTM' : acquisitionDimensionLabel(tab, text);
        return <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }}
          aria-selected={selected} onPress={() => {
            if (!selected) onDimensionChange(tab === 'utm' ? utmDimension : tab);
          }} style={[styles.tab, selected && styles.selectedTab]}>
          <Text style={[styles.tabText, selected && styles.selectedTabText]}>{label}</Text>
        </Pressable>;
      })}
    </ScrollView>
    {isUtmDimension(dimension) ? <View accessibilityLabel={text('UTM parameter', 'UTM 参数')} style={styles.pickerRow}>
      <Text style={styles.pickerLabel}>{text('UTM parameter', 'UTM 参数')}</Text>
      <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accent} style={styles.picker}>
        <Picker selectedValue={dimension} onValueChange={onDimensionChange}>
          {utmDimensions.map(value => <Picker.Item key={value} label={acquisitionDimensionLabel(value, text)} value={value} />)}
        </Picker>
      </Host>
    </View> : null}
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  controls: { gap: spacing.sm },
  tabs: { gap: spacing.xl },
  tab: { minHeight: layout.touchTarget, justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  selectedTab: { borderColor: colors.accent },
  tabText: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  selectedTabText: { color: colors.accent, fontWeight: '600' },
  pickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center', justifyContent: 'space-between' },
  pickerLabel: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  picker: { width: 180, maxWidth: '100%' },
}));
