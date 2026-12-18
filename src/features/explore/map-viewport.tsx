import type { PropsWithChildren } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector, type TouchData } from 'react-native-gesture-handler';
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { G, Svg } from 'react-native-svg';

import { mapHeight, mapWidth } from './country-paths';

const AnimatedGroup = Animated.createAnimatedComponent(G);

type Contact = { x: number; y: number; distance: number };
type Transform = { x: number; y: number; scale: number };

function contact([a, b]: TouchData[]): Contact {
  'worklet';
  if (!b) return { x: a.x, y: a.y, distance: 0 };
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    distance: Math.hypot(a.x - b.x, a.y - b.y),
  };
}

function moveMap(current: Transform, from: Contact, to: Contact, width: number): Transform {
  'worklet';
  const factor = from.distance && to.distance ? to.distance / from.distance : 1;
  const scale = Math.min(6, Math.max(1, current.scale * factor));
  if (scale === 1) return { x: 0, y: 0, scale };
  const ratio = scale / current.scale;
  // Keep the point under the fingers fixed in SVG coordinates, even as the midpoint moves.
  const units = mapWidth / width;
  const x = current.x * ratio + (to.x - from.x * ratio) * units;
  const y = current.y * ratio + (to.y - from.y * ratio) * units;
  return {
    x: Math.max(mapWidth * (1 - scale), Math.min(0, x)),
    y: Math.max(mapHeight * (1 - scale), Math.min(0, y)),
    scale,
  };
}

export function MapViewport({ children }: PropsWithChildren) {
  const width = useSharedValue(0);
  const transform = useSharedValue<Transform>({ x: 0, y: 0, scale: 1 });
  const previous = useSharedValue<Contact | null>(null);
  const active = useSharedValue(false);

  // Track both modes with one recognizer so lifting either finger can continue the drag.
  const gesture = Gesture.Manual()
    .onTouchesDown((event, manager) => {
      previous.set(contact(event.allTouches));
      if (event.numberOfTouches >= 2 && !active.get()) {
        active.set(true);
        manager.activate();
      }
    })
    .onTouchesMove((event, manager) => {
      const from = previous.get();
      if (!from || !width.get() || !event.allTouches.length) return;
      const to = contact(event.allTouches);
      if (!active.get()) {
        if (Math.hypot(to.x - from.x, to.y - from.y) < 5) return;
        if (transform.get().scale === 1) {
          manager.fail();
          return;
        }
        active.set(true);
        manager.activate();
      }
      transform.set(moveMap(transform.get(), from, to, width.get()));
      previous.set(to);
    })
    .onTouchesUp((event, manager) => {
      const remaining = event.allTouches.filter(touch => !event.changedTouches.some(up => up.id === touch.id));
      if (remaining.length) previous.set(contact(remaining));
      else if (active.get()) manager.end();
      else manager.fail();
    })
    .onFinalize(() => {
      previous.set(null);
      active.set(false);
    });

  const animatedProps = useAnimatedProps<{ transform: string; matrix: number[] }>(() => {
    const { x, y, scale } = transform.get();
    const matrix = [scale, 0, 0, scale, x, y];
    return process.env.EXPO_OS === 'web' ? { transform: `matrix(${matrix.join(' ')})` } : { matrix };
  });
  const touchStyle = useAnimatedStyle(() => ({
    touchAction: transform.get().scale > 1 ? 'none' : 'pan-y',
  }));

  return <GestureDetector gesture={gesture} touchAction="pan-y">
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={event => width.set(event.nativeEvent.layout.width)}>
      <Animated.View style={[{ flex: 1 }, process.env.EXPO_OS === 'web' && touchStyle]}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${mapWidth} ${mapHeight}`}>
          <AnimatedGroup animatedProps={animatedProps}>{children}</AnimatedGroup>
        </Svg>
      </Animated.View>
    </View>
  </GestureDetector>;
}
