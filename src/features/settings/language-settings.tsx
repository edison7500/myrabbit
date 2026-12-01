import { Languages } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Text } from 'react-native';

import { Screen } from '@/components/screen';
import { SettingsTable } from '@/components/settings-table';
import { spacing } from '@/constants/theme';
import { createThemedStyles } from '@/constants/themed-styles';
import { languageNames } from '@/localization/language';
import { useLanguage, type Language } from '@/stores/language';
import { useTheme } from '@/stores/theme';

const languages = Object.keys(languageNames) as Language[];

export function LanguageSettings() {
  const { language, text } = useLanguage();

  return <SettingsTable rows={[{
    label: text('Language', '语言'),
    value: languageNames[language],
    leading: Languages,
    href: '/(tabs)/settings/language',
    testID: 'language-settings-row',
  }]} />;
}

export function LanguageSettingsScreen() {
  const { language, text, ready, setLanguage } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const writeInProgress = useRef(false);

  async function selectLanguage(next: Language) {
    if (!ready || next === language || writeInProgress.current) return;
    writeInProgress.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      await setLanguage(next);
    } catch {
      setSaveFailed(true);
    } finally {
      writeInProgress.current = false;
      setSaving(false);
    }
  }

  return <Screen tabScreen navigationHeader title={text('Language', '语言')} description={null}>
    <SettingsTable rows={languages.map(value => ({
      label: languageNames[value],
      selected: value === language,
      disabled: !ready || saving,
      onPress: () => { void selectLanguage(value); },
      testID: `language-option-${value}`,
    }))} />
    {saveFailed ? <Text selectable accessibilityRole="alert" style={styles.error}>
      {text('Could not save your language. Try again.', '无法保存语言设置，请重试。')}
    </Text> : null}
  </Screen>;
}

const themedStyles = createThemedStyles(colors => ({
  error: { color: colors.danger, fontSize: 14, lineHeight: 20, paddingHorizontal: spacing.lg },
}));
