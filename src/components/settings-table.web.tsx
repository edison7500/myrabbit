import { Link } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { Fragment } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { layout, radii, spacing } from '@/constants/theme';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import type { SettingsTableProps } from './settings-table-types';

export type { SettingsTableRow } from './settings-table-types';

export function SettingsTable({ rows, stackValues = false }: SettingsTableProps) {
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  return <View style={styles.table}>
    {rows.map((row, index) => {
      const { href, leading: Leading, value } = row;
      const selectable = !href && row.selected !== undefined;
      const Indicator = href ? ChevronRight : row.selected ? Check : null;
      const a11yLabel = value ? `${row.label}, ${value}` : row.label;
      const title = <Text style={[styles.label, !stackValues && styles.labelColumn, row.disabled && styles.muted]}>{row.label}</Text>;
      const supportingText = value ? <Text style={[styles.value, !stackValues && styles.trailingValue]}>{value}</Text> : null;
      const label = <>
        {Leading ? <Leading size={20} color={row.disabled ? colors.muted : colors.accent} aria-hidden /> : null}
        {stackValues ? <View style={[styles.labelColumn, styles.stackedLabels]}>{title}{supportingText}</View> : <>{title}{supportingText}</>}
        {Indicator ? <Indicator size={href ? 16 : 20} color={href || row.disabled ? colors.muted : colors.accent} aria-hidden /> : null}
      </>;
      const button = <Pressable testID={row.testID} accessibilityLabel={a11yLabel}
        accessibilityRole={href ? 'link' : row.onPress ? 'button' : undefined}
        aria-pressed={selectable ? row.selected : undefined} aria-disabled={row.disabled}
        focusable={!!(href || row.onPress) && !row.disabled}
        disabled={row.disabled} onPress={href ? undefined : row.onPress}>
        {({ pressed }) => <View style={[styles.row, pressed && styles.pressed]}>{label}</View>}
      </Pressable>;
      return (
        <Fragment key={row.testID ?? row.label}>
          {index > 0 ? <View style={[styles.separator, Leading && styles.insetSeparator]} /> : null}
          {href && !row.disabled ? <Link href={href} asChild>{button}</Link> : button}
        </Fragment>
      );
    })}
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  table: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', overflow: 'hidden' },
  row: { minHeight: Math.max(layout.touchTarget, 52), flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  labelColumn: { flex: 1, minWidth: 0 },
  stackedLabels: { gap: spacing.xs },
  label: { color: colors.text, fontSize: 17 },
  value: { color: colors.muted, fontSize: 15 },
  trailingValue: { flexShrink: 1, maxWidth: '44%', textAlign: 'right' },
  muted: { color: colors.muted },
  pressed: { backgroundColor: colors.secondarySurface },
  separator: { marginLeft: spacing.lg, marginRight: spacing.lg, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  insetSeparator: { marginLeft: 48 },
}));
