import { ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react-native';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';
import { zoomWindow, type TrendWindow } from './trend-options';

type ZoomProps = {
  range: TrendWindow; count: number; maxStart: number; onZoom: (range: TrendWindow) => void;
};

export function TrendGestures({ children, onInspect, width, zoom }: {
  children: ReactElement; onInspect: (x: number) => void; width: number; zoom?: ZoomProps;
}) {
  const [origin, setOrigin] = useState<{ range: TrendWindow; anchor: number } | null>(null);
  const scrub = Gesture.Pan().runOnJS(true).maxPointers(1).activeOffsetX([-7, 7]).failOffsetY([-7, 7])
    .onStart(event => onInspect(event.x))
    .onUpdate(event => onInspect(event.x));
  const pinch = Gesture.Pinch().runOnJS(true).enabled(!!zoom)
    .onStart(event => {
      if (zoom) setOrigin({ range: zoom.range, anchor: event.focalX / width });
    })
    .onUpdate(({ scale, focalX }) => {
      if (!zoom || !origin || !Number.isFinite(scale) || scale <= 0) return;
      zoom.onZoom(zoomWindow(origin.range, scale, origin.anchor, focalX / width, zoom.count, zoom.maxStart));
    })
    .onFinalize(() => setOrigin(null));
  return <GestureDetector gesture={Gesture.Race(pinch, scrub)} touchAction="pan-y">{children}</GestureDetector>;
}

export function TrendZoom({ range, count, maxStart, onZoom, selected }: ZoomProps & { selected: number | null }) {
  const { colors } = useTheme();
  const { text } = useLanguage();
  const span = range.end - range.start;
  const focus = selected === null ? 0.5 : (selected - range.start) / span;
  const step = Math.max(1, Math.floor(span / 2));
  const controls = [
    { icon: ChevronLeft, label: text('Earlier times', '更早时段'), disabled: range.start === 0, scale: 1, shift: -step },
    { icon: ZoomOut, label: text('Zoom out', '缩小'), disabled: span === count - 1, scale: 0.5 },
    { icon: RotateCcw, label: text('Reset zoom', '重置缩放'), disabled: span === count - 1, scale: 0 },
    { icon: ZoomIn, label: text('Zoom in', '放大'), disabled: span <= 1, scale: 2 },
    { icon: ChevronRight, label: text('Later times', '更晚时段'), disabled: range.end === count - 1 || range.start >= maxStart, scale: 1, shift: step },
  ];
  return <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' }}>
    {controls.map(({ icon: Icon, label, disabled, scale, shift }) => (
      <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
        onPress={() => onZoom(scale ? zoomWindow(range, scale, focus + (shift ?? 0) / span, focus, count, maxStart) : { start: 0, end: count - 1 })}
        style={({ pressed }) => ({ width: 44, height: 44, justifyContent: 'center', alignItems: 'center', opacity: disabled ? 0.35 : pressed ? 0.6 : 1 })}>
        <Icon size={20} strokeWidth={2} color={disabled ? colors.muted : colors.accent} accessible={false} />
      </Pressable>
    ))}
  </View>;
}
