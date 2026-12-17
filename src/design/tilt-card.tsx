import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from './haptics';
import { spring, TILE_PRESS_SCALE } from './motion';
import { radius as radii } from './tokens';

type Props = {
  width: number;
  height: number;
  /** Corner radius of the card. Default: poster radius. */
  radius?: number;
  /** Most the card leans, in degrees. Default 7. */
  maxTilt?: number;
  /** Wallet-style glass shine sliding across the card. On by default. */
  shine?: boolean;
  /** Off while something else is animating the card (a reveal). Default on. */
  enabled?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Outer style: put glows and shadows here (it is not clipped). */
  style?: StyleProp<ViewStyle>;
  /**
   * Drawn behind the card and tilting with it (unclipped): put a glow or shadow layer here.
   * Never put a solid layer behind a TiltCard outside it: when the card leans its edges
   * pull in and that layer shows as a dark box.
   */
  behind?: ReactNode;
  children?: ReactNode;
};

const clamp = (v: number) => {
  'worklet';
  return Math.max(-1, Math.min(1, v));
};

/**
 * A card that leans under your finger in 3D, like an Apple TV poster or a Wallet card, and eases
 * back level on a spring when you let go. A soft band of glass light slides across it with the
 * tilt, and drifts slowly on its own. All on the UI thread (Gesture Handler + Reanimated).
 * Tap still works (`onPress`). Respects Reduce Motion: no tilt, a still shine.
 * First used by Party's winner screen ("The Spotlight").
 */
export function TiltCard({ width, height, radius = radii.poster, maxTilt = 7, shine = true, enabled = true, onPress, accessibilityLabel, style, behind, children }: Props) {
  const reduced = useReducedMotion();
  const nx = useSharedValue(0);
  const ny = useSharedValue(0);
  const held = useSharedValue(0);
  const drift = useSharedValue(-1);
  const active = enabled && !reduced;

  useEffect(() => {
    if (reduced || !shine) return;
    drift.set(withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(drift);
  }, [reduced, shine, drift]);

  const follow = (x: number, y: number) => {
    'worklet';
    nx.set(withSpring(clamp((x / width) * 2 - 1), spring.tilt));
    ny.set(withSpring(clamp((y / height) * 2 - 1), spring.tilt));
  };
  const settle = () => {
    'worklet';
    nx.set(withSpring(0, spring.tilt));
    ny.set(withSpring(0, spring.tilt));
    held.set(withSpring(0, spring.press));
  };

  const pan = usePanGesture({
    enabled: active,
    onBegin: (e) => {
      'worklet';
      held.set(withSpring(1, spring.press));
      follow(e.x, e.y);
    },
    onUpdate: (e) => {
      'worklet';
      follow(e.x, e.y);
    },
    onFinalize: () => {
      'worklet';
      settle();
    },
  });
  const tap = useTapGesture({
    enabled: !!onPress,
    onActivate: () => {
      'worklet';
      if (onPress) {
        scheduleOnRN(haptics.tap);
        scheduleOnRN(onPress);
      }
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const card = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateY: `${nx.get() * maxTilt}deg` },
      { rotateX: `${-ny.get() * maxTilt}deg` },
      { scale: interpolate(held.get(), [0, 1], [1, 1 - (1 - TILE_PRESS_SCALE) / 2]) },
    ],
  }));
  const band = useAnimatedStyle(() => {
    const lean = Math.min(1, Math.abs(nx.get()) + Math.abs(ny.get()));
    return {
      opacity: 0.22 + 0.4 * lean + 0.12 * held.get(),
      transform: [
        { translateX: (-nx.get() * 0.45 + drift.get() * 0.22) * width },
        { translateY: -ny.get() * 0.35 * height },
        { rotate: '24deg' },
      ],
    };
  });

  return (
    <GestureHandlerRootView style={{ width, height }}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[{ width, height, borderRadius: radius }, style, card]}
          accessible={!!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={accessibilityLabel}>
          {behind}
          <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
            {children}
            {shine ? (
              <Animated.View pointerEvents="none" style={[styles.band, { width: width * 2.2, height: height * 2, left: -width * 0.6, top: -height * 0.5 }, band]}>
                <LinearGradient
                  colors={['rgba(255,255,255,0)', 'rgba(255,250,240,0.10)', 'rgba(255,250,240,0.34)', 'rgba(255,250,240,0.10)', 'rgba(255,255,255,0)']}
                  locations={[0.3, 0.44, 0.5, 0.56, 0.7]}
                  start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
              </Animated.View>
            ) : null}
          </View>
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute' },
});
