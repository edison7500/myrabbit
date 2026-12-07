import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Settings2, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { HostingMode } from '@/storage/connection-config';
import { useLanguage } from '@/stores/language';

type Props = {
  serverUrl: string;
  mode: HostingMode;
  current: boolean;
  disabled: boolean;
  removing: boolean;
  switching: boolean;
  onEdit: () => void;
  onSwitch: () => void;
  onRemove: () => void;
};

export function ConnectionRow({ serverUrl, mode, current, disabled, removing, switching, onEdit, onSwitch, onRemove }: Props) {
  const { text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const row = useRef<SwipeableMethods>(null);
  const [open, setOpen] = useState(false);
  const removeLabel = text('Remove saved connection', '移除已保存的连接');
  const hostingLabel = mode === 'cloud' ? text('Rybbit Cloud', 'Rybbit 云服务') : text('Self-hosted', '自托管');
  const currentLabel = text('Current connection', '当前连接');
  function remove() {
    row.current?.close();
    if (!disabled) onRemove();
  }
  return <Swipeable ref={row} enabled={!disabled} overshootRight={false} overshootLeft={false}
    enableTrackpadTwoFingerGesture rightThreshold={48} containerStyle={styles.container}
    onSwipeableWillOpen={() => setOpen(true)} onSwipeableClose={() => setOpen(false)}
    renderRightActions={() => <View accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
      <Pressable accessibilityRole="button" accessibilityLabel={removeLabel} disabled={disabled}
        onPress={remove} style={styles.remove}>
        <Trash2 size={22} color={colors.onDestructive} accessible={false} /><Text style={styles.removeLabel}>{text('Remove', '移除')}</Text>
      </Pressable>
    </View>}>
    <View style={[styles.card, current && styles.currentCard]}>
      <Pressable accessibilityRole="button" accessibilityLabel={text(`Edit saved connection for ${serverUrl}`, `编辑 ${serverUrl} 的已保存连接`)}
        accessibilityHint={Platform.OS === 'web' ? undefined : text(
          'Swipe left to remove the saved API URL and API key from this device. Server data is kept.',
          '向左滑动可从此设备移除保存的 API 地址和密钥。服务器数据会保留。',
        )}
        accessibilityState={{ selected: current, disabled }}
        accessibilityActions={[{ name: 'delete', label: removeLabel }]}
        onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'delete') remove(); }}
        disabled={disabled} onPress={() => { if (open) row.current?.close(); else onEdit(); }} style={styles.main}>
        <Settings2 size={22} color={colors.accent} accessible={false} />
        <View style={styles.details}>
          <Text style={styles.url}>{serverUrl}</Text>
          <View style={styles.status}>
            {current ? <View accessible={false} style={styles.currentDot} /> : null}
            <Text style={styles.label}>{current ? currentLabel : hostingLabel}</Text>
          </View>
        </View>
        {removing ? <ActivityIndicator color={colors.accent} accessibilityLabel={text('Removing connection', '正在移除连接')} /> : null}
      </Pressable>
      {!current ? <Pressable accessibilityRole="button" accessibilityLabel={text(`Switch to ${serverUrl}`, `切换到 ${serverUrl}`)}
        accessibilityState={{ disabled, busy: switching }} disabled={disabled} onPress={() => { if (open) row.current?.close(); else onSwitch(); }}
        style={({ pressed }) => [styles.switchButton, pressed && { opacity: 0.65 }]}>
        {switching ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.switchLabel}>{text('Switch', '切换')}</Text>}
      </Pressable> : null}
      {Platform.OS === 'web' ? <Pressable accessibilityRole="button" accessibilityLabel={removeLabel}
        disabled={disabled} onPress={remove} style={styles.webRemove}><Trash2 size={20} color={colors.danger} accessible={false} /></Pressable> : null}
    </View>
  </Swipeable>;
}

const themedStyles = createThemedStyles(colors => ({
  container: { borderRadius: 20, borderCurve: 'continuous', overflow: 'hidden' },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface },
  currentCard: { backgroundColor: colors.accentSurface },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 64 },
  details: { flex: 1, gap: 6 },
  url: { color: colors.text, fontSize: 16, lineHeight: 22 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  currentDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.positive },
  label: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  switchButton: { minWidth: 52, minHeight: 44, justifyContent: 'center', alignItems: 'center', marginRight: 12, paddingHorizontal: 6 },
  switchLabel: { color: colors.accent, fontSize: 15 },
  remove: { flex: 1, minWidth: 96, paddingHorizontal: 16, minHeight: 48, gap: 6, backgroundColor: colors.destructive, alignItems: 'center', justifyContent: 'center' },
  removeLabel: { color: colors.onDestructive, fontSize: 15 },
  webRemove: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
}));
