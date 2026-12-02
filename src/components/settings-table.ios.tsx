import { Host } from '@expo/ui';
import { Button, Divider, HStack, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits, accessibilityHidden, accessibilityLabel, accessibilityValue, buttonStyle, contentShape,
  disabled, font, foregroundStyle, frame, layoutPriority, lineLimit, multilineTextAlignment, padding, shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useRouter } from 'expo-router';
import { Check, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Fragment } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { layout, radii, spacing } from '@/constants/theme';
import { useTheme } from '@/stores/theme';
import type { SettingsTableProps } from './settings-table-types';

export type { SettingsTableRow } from './settings-table-types';

const rowLayout = [
  padding({ horizontal: spacing.lg, vertical: spacing.md }),
  frame({ maxWidth: Infinity, minHeight: 52, alignment: 'leading' }),
  contentShape(shapes.rectangle()),
];

function RowIcon({ icon: Icon, size, color, hidden }: { icon: LucideIcon; size: number; color: string; hidden?: boolean }) {
  return <HStack modifiers={[frame({ width: size, height: size }), accessibilityHidden()]}>
    <RNHostView matchContents>
      <View collapsable={false} pointerEvents="none" accessibilityElementsHidden
        style={{ width: size, height: size, ...(hidden ? { opacity: 0 } : {}) }}>
        <Icon size={size} color={color} accessible={false} />
      </View>
    </RNHostView>
  </HStack>;
}

export function SettingsTable({ rows, stackValues = false }: SettingsTableProps) {
  const { colors, scheme } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const router = useRouter();
  const stackValue = stackValues || fontScale > 1.3;
  const valueWidth = Math.min(200, Math.max(72, (width - 2 * layout.screenPadding) * 0.43));

  return (
    <View style={[styles.table, { backgroundColor: colors.surface }]}>
      <Host colorScheme={scheme} seedColor={colors.accent} matchContents={{ vertical: true }} ignoreSafeArea="all" style={styles.host}>
        <VStack alignment="leading" spacing={0}>
          {rows.map((row, index) => {
            const { href, leading: Leading, selected, value } = row;
            const action = row.disabled ? undefined : href ? () => router.navigate(href) : row.onPress;
            // Keep the hosted check mounted while selection moves between rows.
            const Indicator = href ? ChevronRight : selected !== undefined ? Check : null;
            return (
              <Fragment key={row.testID ?? row.label}>
                {index > 0 ? <Divider modifiers={[padding({ leading: Leading ? 48 : spacing.lg, trailing: spacing.lg })]} /> : null}
                <Button onPress={action} testID={row.testID}
                  modifiers={[buttonStyle('plain'), accessibilityLabel(row.label), ...(value ? [accessibilityValue(value)] : []),
                    ...(selected && !href ? [accessibilityAddTraits(['isSelected'])] : []), ...(row.disabled ? [disabled()] : [])]}>
                  <HStack spacing={spacing.md} modifiers={rowLayout}>
                    {Leading ? <RowIcon icon={Leading} size={20} color={row.disabled ? colors.muted : colors.accent} /> : null}
                    <VStack alignment="leading" spacing={2} modifiers={[layoutPriority(1)]}>
                      <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(row.disabled ? colors.muted : colors.text)]}>{row.label}</Text>
                      {stackValue && value ? <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.muted)]}>{value}</Text> : null}
                    </VStack>
                    <Spacer />
                    {!stackValue && value ? <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(colors.muted),
                      multilineTextAlignment('trailing'), lineLimit(2), frame({ maxWidth: valueWidth, alignment: 'trailing' })]}>{value}</Text> : null}
                    {Indicator ? <RowIcon icon={Indicator} size={href ? 16 : 20} color={href || row.disabled ? colors.muted : colors.accent}
                      hidden={!href && !selected} /> : null}
                  </HStack>
                </Button>
              </Fragment>
            );
          })}
        </VStack>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { alignSelf: 'stretch' },
  table: { borderRadius: radii.card, borderCurve: 'continuous', overflow: 'hidden' },
});
