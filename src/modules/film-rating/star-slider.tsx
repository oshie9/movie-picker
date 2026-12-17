import RNMaskedView from '@react-native-masked-view/masked-view';
import { SymbolView } from 'expo-symbols';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ComponentType, type ReactElement } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { scheduleOnRN } from 'react-native-worklets';

import { colors, easeOut, spring } from '@/design';

import { blend } from './blend';

const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

export const STAR = 46;
const STARS = [1, 2, 3, 4, 5];
const FILL = { duration: 90, easing: easeOut };

/** Finger x (inside the row) to a half-star value, 0.5 to 5. Left half of a star = .5. */
export function valueAt(x: number, width: number) {
  'worklet';
  const halves = Math.ceil((x / width) * 10);
  return Math.min(10, Math.max(1, halves)) / 2;
}

type Props = {
  /** Live value on the UI thread (0 = not rated). */
  value: SharedValue<number>;
  /** 1 while a finger is sliding. */
  active: SharedValue<number>;
  /** Bumped by one for every 5 star celebration. */
  celebrate: SharedValue<number>;
  /** Row scale for the release pulse. */
  pulse: SharedValue<number>;
  /** 0 to 1 gold glow behind the stars. */
  glow: SharedValue<number>;
  /** 0 to 1: the 5 star state (glow). */
  five: SharedValue<number>;
  /** Average of the touched detail sliders (0 = none), blended in on release. */
  avg: SharedValue<number>;
  slide: boolean;
  effects: boolean;
  onTick: () => void;
  /** Gut stars the finger chose, and the final blended rating. */
  onRelease: (gut: number, final: number) => void;
};

/**
 * Five stars you can tap or slide across. Everything visual runs on the UI thread (Reanimated +
 * Gesture Handler), so the fill tracks the finger at the screen's full refresh rate.
 */
export function StarSlider({ value, active, celebrate, pulse, glow, five, avg, slide, effects, onTick, onRelease }: Props) {
  const [width, setWidth] = useState(0);
  const w = useSharedValue(0);

  // The release, started on the UI thread in the same frame the finger lifts.
  const release = (gut: number) => {
    'worklet';
    const v = blend(gut, avg.value);
    if (v !== value.value) value.set(v);
    if (effects) {
      if (v === 5) {
        celebrate.set(celebrate.value + 1);
        five.set(withSpring(1, spring.gentle));
        glow.set(withSequence(withTiming(1, { duration: 200, easing: easeOut }), withTiming(0.5, { duration: 700, easing: easeOut })));
        pulse.set(withSequence(withTiming(1.08, { duration: 120, easing: easeOut }), withSpring(1, spring.bouncy)));
      } else {
        pulse.set(withSequence(withTiming(1.05, { duration: 100, easing: easeOut }), withSpring(1, spring.bouncy)));
      }
    }
    scheduleOnRN(onRelease, gut, v);
  };

  const pan = usePanGesture({
    enabled: slide,
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onActivate: (e) => {
      'worklet';
      active.set(withTiming(1, FILL));
      value.set(valueAt(e.x, w.value));
    },
    onUpdate: (e) => {
      'worklet';
      const v = valueAt(e.x, w.value);
      if (v !== value.value) value.set(v);
    },
    onDeactivate: () => {
      'worklet';
      active.set(withTiming(0, FILL));
      release(value.value);
    },
  });
  const tap = useTapGesture({
    onActivate: (e) => {
      'worklet';
      value.set(valueAt(e.x, w.value));
      release(value.value);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  // A light tick on every half star while the finger slides.
  useAnimatedReaction(() => value.value, (now, before) => {
    if (before !== null && now !== before && active.value > 0) scheduleOnRN(onTick);
    // Leaving 5 stars dims the gold.
    if (now < 5 && five.value > 0) {
      five.set(withTiming(0, FILL));
      glow.set(withTiming(0, FILL));
    }
  });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ shadowOpacity: glow.value }));

  return (
    <GestureHandlerRootView style={styles.root}>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.row, rowStyle]} onLayout={(e) => { setWidth(e.nativeEvent.layout.width); w.set(e.nativeEvent.layout.width); }}
          hitSlop={{ top: 14, bottom: 14 }}>
          <Animated.View style={[styles.cells, styles.glow, glowStyle]}>
            {STARS.map((n) => <Star key={n} n={n} value={value} celebrate={celebrate} effects={effects} />)}
          </Animated.View>
          {effects && width > 0 ? <Shimmer width={width} celebrate={celebrate} /> : null}
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

function Star({ n, value, celebrate, effects }: { n: number; value: SharedValue<number>; celebrate: SharedValue<number>; effects: boolean }) {
  const fill = useSharedValue(Math.min(1, Math.max(0, value.value - (n - 1))));
  const scale = useSharedValue(1);

  useAnimatedReaction(() => Math.min(1, Math.max(0, value.value - (n - 1))), (now, before) => {
    if (now === before) return;
    fill.set(withTiming(now, FILL));
    // The star that just changed pops, so the eye follows the finger.
    if (effects && before !== null && Math.ceil(value.value) === n) {
      scale.set(withSequence(withTiming(1.2, { duration: 70, easing: easeOut }), withSpring(1, spring.bouncy)));
    }
  });
  // 5 star wave: each star jumps a beat after the one before it.
  useAnimatedReaction(() => celebrate.value, (now, before) => {
    if (before === null || now === before) return;
    scale.set(withDelay((n - 1) * 55, withSequence(withTiming(1.32, { duration: 120, easing: easeOut }), withSpring(1, { damping: 9, stiffness: 260, mass: 0.8 }))));
  });

  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const clip = useAnimatedStyle(() => ({ width: STAR * fill.value }));

  return (
    <View style={styles.cell}>
      <Animated.View style={[styles.star, pop]}>
        <SymbolView name="star.fill" size={STAR} tintColor={colors.surfaceRaised} style={styles.symbol} />
        <Animated.View style={[styles.clip, clip]}>
          <SymbolView name="star.fill" size={STAR} tintColor={colors.primaryFill} style={styles.symbol} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** A bright band that sweeps across the stars (and only the stars) on a 5 star rating. */
function Shimmer({ width, celebrate }: { width: number; celebrate: SharedValue<number> }) {
  const x = useSharedValue(-1);
  useAnimatedReaction(() => celebrate.value, (now, before) => {
    if (before === null || now === before) return;
    x.set(-1);
    x.set(withDelay(140, withTiming(1, { duration: 760, easing: easeOut })));
  });
  const band = width * 0.5;
  const sweep = useAnimatedStyle(() => ({
    opacity: x.value <= -1 || x.value >= 1 ? 0 : 1,
    transform: [{ translateX: -band + (x.value + 1) / 2 * (width + band) }, { skewX: '-18deg' }],
  }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <MaskedView style={StyleSheet.absoluteFill}
        maskElement={<View style={styles.cells}>{STARS.map((n) => (
          <View key={n} style={styles.cell}><SymbolView name="star.fill" size={STAR} tintColor="#000" style={styles.symbol} /></View>
        ))}</View>}>
        <Animated.View style={[{ width: band, height: '100%' }, sweep]}>
          <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,250,235,0.95)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </MaskedView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: STAR + 12 },
  row: { height: STAR + 12, justifyContent: 'center' },
  cells: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  // Shadow on a view with no background follows its content: the stars themselves glow.
  glow: { shadowColor: colors.warmLight, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0 },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  star: { width: STAR, height: STAR },
  symbol: { width: STAR, height: STAR },
  clip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
