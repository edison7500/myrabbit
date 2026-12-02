import { Column, Host, ListItem, RNHostView } from '@expo/ui';
import { HorizontalDivider } from '@expo/ui/jetpack-compose';
import { fillMaxWidth, padding, selectable, testID } from '@expo/ui/jetpack-compose/modifiers';
import { useRouter } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { radii, spacing } from '@/constants/theme';
import { useTheme } from '@/stores/theme';
import type { SettingsTableProps } from './settings-table-types';

export type { SettingsTableRow } from './settings-table-types';

export function SettingsTable({ rows }: SettingsTableProps) {
  const { colors, scheme } = useTheme();
  const router = useRouter();
  return (
    <Host colorScheme={scheme} seedColor={colors.accent} matchContents={{ vertical: true }} ignoreSafeArea="all" style={styles.host}>
      <Column spacing={0} style={{ backgroundColor: colors.surface, borderRadius: radii.card }}>
        {rows.map((row, index) => {
          const { href, leading: Leading, selected } = row;
          const action = row.disabled ? undefined : href ? () => router.navigate(href) : row.onPress;
          const selection = !href && selected !== undefined && action ? selectable(selected, action, 'radioButton') : null;
          const disabledChoice = !href && row.disabled && selected !== undefined;
          const Indicator = href ? ChevronRight : selected !== undefined ? Check : null;
          return (
            <Fragment key={row.testID ?? row.label}>
              {index > 0 ? <HorizontalDivider color={colors.border} thickness={StyleSheet.hairlineWidth}
                modifiers={[padding(row.leading ? 48 : spacing.lg, 0, spacing.lg, 0)]} /> : null}
              <ListItem onPress={selection ? undefined : action} testID={row.testID}
                modifiers={[fillMaxWidth(), ...(selection ? [selection] : []), ...(row.testID ? [testID(row.testID)] : [])]}
                colors={{ containerColor: colors.surface, contentColor: row.disabled ? colors.muted : colors.text, supportingContentColor: colors.muted }}
                supportingText={row.value}
                leading={Leading ? <RNHostView matchContents><View collapsable={false} pointerEvents="none" importantForAccessibility="no-hide-descendants">
                  <Leading size={20} color={row.disabled ? colors.muted : colors.accent} accessible={false} />
                </View></RNHostView> : null}
                trailing={Indicator ? <RNHostView matchContents><View collapsable={false} pointerEvents="none" importantForAccessibility="no-hide-descendants"
                  style={!href && !selected ? styles.hiddenIndicator : undefined}>
                  <Indicator size={href ? 16 : 20} color={href || row.disabled ? colors.muted : colors.accent} accessible={false} />
                </View></RNHostView> : null}>
                {disabledChoice ? <RNHostView matchContents>
                  <Text accessible accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: true }}
                    style={[styles.disabledChoice, { color: colors.muted }]}>{row.label}</Text>
                </RNHostView> : row.label}
              </ListItem>
            </Fragment>
          );
        })}
      </Column>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: { alignSelf: 'stretch' },
  hiddenIndicator: { opacity: 0 },
  disabledChoice: { fontSize: 16 },
});
