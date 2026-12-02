import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createThemedStyles } from '@/constants/themed-styles';
import { layout, radii, spacing, typography } from '@/constants/theme';
import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';

type Props = { model: string; provider: string; destination: string };
type Anchor = { right: number; top: number; bottom: number; windowWidth: number; windowHeight: number };

export function ReportModelInfo({ model, provider, destination }: Props) {
  const { text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const trigger = useRef<View>(null);
  const [measuredAnchor, setAnchor] = useState<Anchor | null>(null);
  const anchor = measuredAnchor?.windowWidth === width && measuredAnchor.windowHeight === height ? measuredAnchor : null;

  function showTip() {
    trigger.current?.measureInWindow((x, y, triggerWidth, triggerHeight) => {
      if (triggerWidth <= 0 || triggerHeight <= 0) return;
      setAnchor({ right: x + triggerWidth, top: y, bottom: y + triggerHeight, windowWidth: width, windowHeight: height });
    });
  }

  function closeTip() {
    setAnchor(null);
  }

  const leftEdge = insets.left + spacing.md;
  const rightEdge = width - insets.right - spacing.md;
  const tipWidth = Math.min(300, rightEdge - leftEdge);
  const spaceAbove = anchor ? anchor.top - insets.top - spacing.md : 0;
  const spaceBelow = anchor ? height - insets.bottom - spacing.md - anchor.bottom : 0;
  const placeAbove = spaceAbove >= spaceBelow;

  return <>
    <Pressable ref={trigger} testID="ai-report-model" accessibilityRole="button" accessibilityLabel={model}
      accessibilityHint={text('Shows the provider and where report data is sent.', '显示模型供应商及数据发送目的地。')}
      accessibilityState={{ expanded: Boolean(anchor) }} onPress={showTip} onLongPress={showTip}
      style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}>
      <Text style={styles.label} numberOfLines={1} ellipsizeMode="middle">{model}</Text>
    </Pressable>
    {anchor && tipWidth > 0 ? <Modal visible transparent presentationStyle="overFullScreen" animationType="none"
      statusBarTranslucent navigationBarTranslucent onRequestClose={closeTip}>
      <View style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={closeTip}>
        <Pressable testID="ai-report-model-tip-backdrop" accessibilityRole="button"
          accessibilityLabel={text('Close model information', '关闭模型信息')} style={styles.backdrop} onPress={closeTip} />
        <View testID="ai-report-model-tip" accessibilityLiveRegion="polite" style={[styles.tip, {
          width: tipWidth,
          left: Math.max(leftEdge, Math.min(anchor.right - tipWidth, rightEdge - tipWidth)),
          maxHeight: Math.max(spaceAbove, spaceBelow) - spacing.xs,
        }, placeAbove ? { bottom: height - anchor.top + spacing.xs } : { top: anchor.bottom + spacing.xs }]}>
          <ScrollView bounces={false} contentContainerStyle={styles.tipContent}>
            <Text selectable style={styles.tipTitle}>{provider} · {model}</Text>
            <Text selectable style={styles.detail}>{text(`Aggregate analytics are sent to ${destination}.`, `汇总分析数据将发送给 ${destination}。`)}</Text>
          </ScrollView>
        </View>
      </View>
    </Modal> : null}
  </>;
}

const themedStyles = createThemedStyles(colors => ({
  trigger: { marginStart: 'auto', minWidth: 0, minHeight: layout.touchTarget, flexShrink: 1, justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  label: { ...typography.label, color: colors.muted, textAlign: 'right' },
  overlay: { flex: 1 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  tip: { position: 'absolute', backgroundColor: colors.surface, borderRadius: radii.control, borderCurve: 'continuous',
    borderWidth: 1, borderColor: colors.border, boxShadow: '0px 6px 24px rgba(0, 0, 0, 0.18)' },
  tipContent: { gap: spacing.xs, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  tipTitle: { ...typography.label, color: colors.text, fontWeight: '600' },
  detail: { ...typography.label, color: colors.muted },
}));
