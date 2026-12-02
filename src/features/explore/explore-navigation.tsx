import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';
import { BottomSheet, Host, RNHostView } from '@expo/ui';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import type { AnalyticsDateRange } from '@/api/rybbit/date-range';
import { SiteSwitcher } from '@/components/analytics-controls';
import { CustomDateRangeForm, DateRangeSelector } from '@/components/date-range-selector';
import { layout } from '@/constants/theme';

import { siteHeading } from '@/features/overview/overview-state';
import { useSession } from '@/stores/session';

export function ExploreNavigation({ disabled, onRangeChange }: { disabled: boolean; onRangeChange: (range: AnalyticsDateRange) => void }) {
  const { text } = useLanguage();
  const { colors, scheme } = useTheme();
  const navigation = useNavigation('/');
  const { site, dateRange, timeZone } = useSession();
  const { width } = useWindowDimensions();
  const [customOpen, setCustomOpen] = useState(false);
  const isIOS = process.env.EXPO_OS === 'ios';
  const label = siteHeading(site, text('Your site analytics.', '站点分析'));
  useFocusEffect(useCallback(() => {
    if (isIOS) return;
    const title = () => <SiteSwitcher siteLabel={label} navbar width={Math.min(260, Math.max(90, width - 184))} />;
    const date = () => <DateRangeSelector value={dateRange} timeZone={timeZone} disabled={disabled} navbar
      onCustomRequest={() => setCustomOpen(true)} onChange={onRangeChange} />;
    navigation.setOptions({ headerTitle: title, headerRight: date,
      unstable_headerRightItems: () => [{ type: 'custom', element: date(), hidesSharedBackground: true }],
    });
    return () => navigation.setOptions({ headerTitle: undefined, headerRight: undefined, unstable_headerRightItems: undefined });
  }, [dateRange, disabled, isIOS, label, navigation, onRangeChange, timeZone, width]));

  const sheet = <Host colorScheme={scheme} seedColor={colors.accent} style={{ position: 'absolute' }}>
    <BottomSheet isPresented={customOpen} onDismiss={() => setCustomOpen(false)} snapPoints={['half', 'full']}
      containerColor={colors.background} contentPadding={layout.screenPadding}>
      {/* iOS can present the sheet at a different width from the app window. */}
      <RNHostView matchContents={!isIOS}>
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
          style={isIOS ? { flex: 1 } : { width: Math.max(1, width - 2 * layout.screenPadding) }}>
          <View style={{ width: '100%', maxWidth: layout.contentWidth, alignSelf: 'center', gap: 16, paddingBottom: 24 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <Text accessibilityRole="header" style={{ flexShrink: 1, fontSize: 22, fontWeight: '700', color: colors.text }}>{text('Custom dates', '自定义日期')}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={text('Close custom dates', '关闭自定义日期')} onPress={() => setCustomOpen(false)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: colors.accent, fontSize: 16 }}>{text('Done', '完成')}</Text>
              </Pressable>
            </View>
            {customOpen ? <CustomDateRangeForm value={dateRange} timeZone={timeZone} disabled={disabled}
              onChange={range => { setCustomOpen(false); onRangeChange(range); }} /> : null}
          </View>
        </ScrollView>
      </RNHostView>
    </BottomSheet>
  </Host>;

  // Keep the native large title free of custom title views and filter controls.
  // This component lives inside the screen's scroll view on iOS.
  if (isIOS) return <View>
    <DateRangeSelector value={dateRange} timeZone={timeZone} disabled={disabled}
      leadingControl={<SiteSwitcher siteLabel={label} />}
      onCustomRequest={() => setCustomOpen(true)} onChange={onRangeChange} />
    {sheet}
  </View>;
  return sheet;
}
