import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming,
} from 'react-native-reanimated';

import { AmbientGlow, colors, imageCache, prefetchImages, radius } from '@/design';

/** Where the four posters sit, as fractions of the screen, and how they lean and drift. */
const SLOTS = [
  { x: -0.18, y: -0.04, w: 0.62, rot: -8, dx: 14, dy: 10, dur: 17000, opacity: 0.55 },
  { x: 0.56, y: 0.08, w: 0.56, rot: 7, dx: -12, dy: 14, dur: 21000, opacity: 0.45 },
  { x: 0.02, y: 0.52, w: 0.52, rot: 5, dx: 10, dy: -12, dur: 19000, opacity: 0.4 },
  { x: 0.6, y: 0.6, w: 0.58, rot: -6, dx: -14, dy: -10, dur: 23000, opacity: 0.5 },
] as const;

/**
 * The room behind Party setup: a few of your films' posters, far out of focus and dimmed, drifting
 * slowly deep in the background, lit by the lead poster's own colours, under a dark scrim so the
 * glass tiles and white text sit on it calmly. Each step brings in a different set (cross-faded).
 * All motion is on the UI thread; still under Reduce Motion.
 */
export function SetupBackdrop({ posters, step }: { posters: string[]; step: number }) {
  const { width, height } = useWindowDimensions();

  // Warm the cache for every step's posters up front, so nothing pops in on Continue.
  useEffect(() => { prefetchImages(posters); }, [posters]);

  const shown = useMemo(() => {
    if (!posters.length) return [];
    return SLOTS.map((_, i) => posters[(step * SLOTS.length + i) % posters.length]);
  }, [posters, step]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.room]}>
      {shown.map((src, i) => (
        <DriftPoster key={i} src={src} slot={i} width={width} height={height} />
      ))}
      <AmbientGlow image={shown[0]} strength={0.4} breathe />
      {/* Scrim: darkest where text and tiles sit, a little light let through at the top. */}
      <LinearGradient
        colors={['rgba(8,8,10,0.55)', 'rgba(8,8,10,0.62)', 'rgba(8,8,10,0.78)', colors.backgroundDeep]}
        locations={[0, 0.35, 0.75, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

function DriftPoster({ src, slot, width, height }: { src: string | undefined; slot: number; width: number; height: number }) {
  const s = SLOTS[slot];
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  const w = s.w * width;
  const h = w * 1.5;

  useEffect(() => {
    if (reduced) return;
    t.set(withDelay(slot * 900, withRepeat(withTiming(1, { duration: s.dur, easing: Easing.inOut(Easing.sin) }), -1, true)));
    return () => cancelAnimation(t);
  }, [reduced, slot, s.dur, t]);

  const drift = useAnimatedStyle(() => ({
    transform: [
      { translateX: s.dx * (t.get() * 2 - 1) },
      { translateY: s.dy * (t.get() * 2 - 1) },
      { rotate: `${s.rot + (t.get() - 0.5) * 2}deg` },
      { scale: 1 + 0.04 * t.get() },
    ],
  }));

  if (!src) return null;
  return (
    <Animated.View style={[styles.poster, { left: s.x * width, top: s.y * height, width: w, height: h, opacity: s.opacity }, drift]}>
      <Image source={src} cachePolicy={imageCache} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={26}
        transition={{ duration: 700, effect: 'cross-dissolve' }} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  room: { backgroundColor: colors.backgroundDeep, overflow: 'hidden' },
  poster: { position: 'absolute', borderRadius: radius.lg, overflow: 'hidden' },
});
