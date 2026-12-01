import { createThemedStyles } from '@/constants/themed-styles';
import { Monitor, Moon, Sun, SunMoon, type LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { Screen } from '@/components/screen';
import { SettingsTable } from '@/components/settings-table';
import { spacing, type AppearancePreference } from '@/constants/theme';
import { localizeError } from '@/localization/errors';
import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';

const themeOptions = {
  auto: { label: ['Auto', '自动'], leading: Monitor },
  light: { label: ['Light', '浅色'], leading: Sun },
  dark: { label: ['Dark', '深色'], leading: Moon },
} satisfies Record<AppearancePreference, { label: [string, string]; leading: LucideIcon }>;
const themePreferences = Object.keys(themeOptions) as AppearancePreference[];

export function AppearanceSettings() {
  const { scheme, preference } = useTheme();
  const { text } = useLanguage();
  const styles = themedStyles[scheme];
  return <View style={styles.group}>
    <Text accessibilityRole="header" style={styles.label}>{text('APPEARANCE', '外观')}</Text>
    <SettingsTable rows={[{
      label: text('Theme', '主题'),
      value: text(...themeOptions[preference].label),
      leading: SunMoon,
      href: '/(tabs)/settings/theme',
    }]} />
  </View>;
}

export function ThemeSettingsScreen() {
  const { scheme, preference, ready, saving, error, setPreference } = useTheme();
  const { language, text } = useLanguage();
  const styles = themedStyles[scheme];
  return <Screen tabScreen navigationHeader title={text('Theme', '主题')} description={null}>
    <View style={styles.group}>
      <SettingsTable rows={themePreferences.map(value => ({
        label: text(...themeOptions[value].label),
        leading: themeOptions[value].leading,
        selected: preference === value,
        disabled: !ready || saving,
        onPress: () => { void setPreference(value); },
      }))} />
      <Text style={styles.help}>{text('Auto follows your device’s appearance.', '自动模式会跟随设备的外观设置。')}</Text>
      {error ? <Text selectable accessibilityRole="alert" style={styles.error}>{localizeError(error, language)}</Text> : null}
    </View>
  </Screen>;
}

const themedStyles = createThemedStyles(colors => ({
  group: { gap: spacing.sm },
  label: { color: colors.muted, fontSize: 13, paddingHorizontal: spacing.lg },
  help: { color: colors.muted, fontSize: 13, lineHeight: 20, paddingHorizontal: spacing.lg },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20, paddingHorizontal: spacing.lg },
}));
