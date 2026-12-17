import { Image } from 'expo-image';
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, FadeIn, interpolate, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue,
  withDelay, withSequence, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, haptics, imageCache, prefetchImages, radius, shadow, space, spring, type } from '@/design';

import { SetupBackdrop } from './setup-backdrop';

export type ReelFilm = { key: string; poster: string | null | undefined; title: string };

/** How far past the winner the slow crawl tips before the spring pulls it back into the marker. */
const TIP = 0.12;
/** Shape of the long ease-out: higher crawls longer at the end. */
const EASE_POWER = 2.8;
/** Posters per second at the very start. */
const TOP_SPEED = 20;
/** Never two ticks closer than this, so the fast part reads as ticks, not a buzz. */
const TICK_GAP_MS = 80;

/** A small copy of a TMDB poster: plenty under a blur and quick to decode. */
const small = (url: string) => url.replace(/\/w\d+\//, '/w185/');

/**
 * The strip: the films in a random order, repeated until the loop is long enough that the seam is
 * always off screen (two tied films become A B A B ...), and the distance to the winner, in whole
 * laps, so the reel starts at about TOP_SPEED.
 */
function makePlan(count: number, winner: number) {
  const order = Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5);
  const reps = Math.max(1, Math.ceil(8 / count));
  const strip = Array.from({ length: reps }, () => order).flat();
  const len = strip.length;
  const home = strip.indexOf(winner);
  const duration = 8000 + Math.random() * 2000;
  const want = (TOP_SPEED * duration) / 1000 / EASE_POWER;
  const laps = Math.max(1, Math.round((want - home) / len));
  return { strip, len, target: home + laps * len, duration };
}

/**
 * The Shuffle reel: the picked films' posters on a looped strip, rushing under a fixed lit marker,
 * slowing over 8 to 10 seconds with ticks that space out and grow, and landing on the winner.
 * The winner is drawn before the reel starts; the reel is rigged to land on it exactly.
 * Everything that moves runs on the UI thread; JS only hears about ticks (throttled) and the landing.
 * Tap anywhere to skip to the landing. Reduce Motion: a short cross-fade onto the winner, no spin.
 */
export function ShuffleReel({ films, winner, onDone }: { films: ReelFilm[]; winner: number; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();

  const cardW = Math.round(width * 0.46);
  const cardH = Math.round(cardW * 1.5);
  const pitch = cardW + 18;

  // The strip: the films in a random order, repeated until the loop is long enough that the
  // seam is always off screen (two tied films become A B A B ...).
  // Fixed for the life of the reel.
  const [plan] = useState(() => makePlan(films.length, winner));

  const x = useSharedValue(0);
  const speed = useSharedValue(TOP_SPEED);
  const land = useSharedValue(0);
  const bloom = useSharedValue(0);
  const shown = useSharedValue(0);
  const hint = useSharedValue(0);
  const lastX = useSharedValue(0);
  const lastTick = useSharedValue(0);
  const lastSlot = useSharedValue(0);
  const ticking = useSharedValue(true);

  const finished = useRef(false);
  const [landed, setLanded] = useState(false);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (doneTimer.current) clearTimeout(doneTimer.current); }, []);

  useEffect(() => { prefetchImages(films.flatMap((f) => (f.poster ? [f.poster, small(f.poster)] : []))); }, [films]);

  const onLand = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    haptics.thud();
    setLanded(true);
    doneTimer.current = setTimeout(onDone, 1050);
  }, [onDone]);

  /** The tick, growing as the reel slows: a selection click, then light, then medium. */
  const tick = useCallback((v: number) => {
    if (v > 7) haptics.select();
    else if (v > 2.2) haptics.press();
    else haptics.commit();
  }, []);

  // The landing itself (UI thread): pull back into the marker with a spring, lift and bloom.
  const settle = useCallback(() => {
    'worklet';
    ticking.set(false);
    x.set(withSpring(plan.target, spring.gentle));
    land.set(withSpring(1, spring.bouncy));
    bloom.set(withSequence(withTiming(1, { duration: 240, easing: Easing.out(Easing.quad) }), withTiming(0.55, { duration: 900 })));
    hint.set(withTiming(0, { duration: 200 }));
    scheduleOnRN(onLand);
  }, [plan.target, x, land, bloom, hint, ticking, onLand]);

  // Speed and ticks, measured once a frame on the UI thread.
  useFrameCallback((frame) => {
    const now = frame.timestamp;
    const dt = frame.timeSincePreviousFrame ?? 16;
    const cur = x.get();
    const v = (Math.abs(cur - lastX.get()) * 1000) / Math.max(dt, 1);
    speed.set(speed.get() * 0.7 + v * 0.3);
    lastX.set(cur);
    const slot = Math.floor(cur + 0.5);
    if (slot !== lastSlot.get()) {
      lastSlot.set(slot);
      if (ticking.get() && now - lastTick.get() >= TICK_GAP_MS) {
        lastTick.set(now);
        scheduleOnRN(tick, speed.get());
      }
    }
  });

  // Start: fade the room in and set the reel running.
  useEffect(() => {
    shown.set(withTiming(1, { duration: reduced ? 380 : 260 }));
    if (reduced) {
      x.set(plan.target);
      lastX.set(plan.target);
      lastSlot.set(plan.target);
      ticking.set(false);
      const t = setTimeout(() => {
        land.set(withSpring(1, spring.snappy));
        bloom.set(withSequence(withTiming(1, { duration: 240 }), withTiming(0.55, { duration: 700 })));
        onLand();
      }, 450);
      return () => clearTimeout(t);
    }
    hint.set(withDelay(900, withTiming(1, { duration: 400 })));
    x.set(withTiming(plan.target + TIP, { duration: plan.duration, easing: Easing.out(Easing.poly(EASE_POWER)) }, (done) => {
      if (done) settle();
    }));
    return () => cancelAnimation(x);
    // Runs once: the plan is fixed for the life of the reel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Tap anywhere: jump close to the end and play the landing. */
  const skip = () => {
    if (reduced || finished.current) return;
    cancelAnimation(x);
    const from = Math.max(x.get(), plan.target - 2.6);
    x.set(from);
    lastX.set(from);
    x.set(withTiming(plan.target + TIP, { duration: 950, easing: Easing.out(Easing.cubic) }, (done) => {
      if (done) settle();
    }));
  };

  const posters = useMemo(() => films.map((f) => f.poster).filter((p): p is string => !!p), [films]);
  const winnerPoster = films[winner]?.poster ?? null;
  const centreY = insets.top + (height - insets.top - insets.bottom) * 0.46;

  const room = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const hintStyle = useAnimatedStyle(() => ({ opacity: hint.get() * 0.7 }));
  const bloomStyle = useAnimatedStyle(() => ({
    opacity: bloom.get() * 0.9,
    transform: [{ scale: 1 + 0.22 * bloom.get() }],
  }));
  const markerStyle = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * land.get() }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.room, room]}>
      <SetupBackdrop posters={posters} step={0} />
      <Pressable style={StyleSheet.absoluteFill} onPress={skip} accessibilityRole="button"
        accessibilityLabel={landed ? `${films[winner]?.title ?? 'Winner'} chosen` : 'Shuffling. Tap to skip.'}>
        <View style={[styles.header, { top: insets.top + 64 }]}>
          <Text style={[type.eyebrow, styles.eyebrow]}>SHUFFLE</Text>
          {landed ? (
            <Animated.Text entering={FadeIn.duration(320)} style={[type.title2, styles.title]} numberOfLines={2}>
              {films[winner]?.title}
            </Animated.Text>
          ) : (
            <Text style={[type.headline, styles.title]}>Leaving it to chance…</Text>
          )}
        </View>

        {/* The soft light under the marker, and the winner's own light blooming on landing. */}
        <View pointerEvents="none" style={[styles.centreGlow, { top: centreY - cardH * 0.6, left: width / 2 - cardW * 0.75, width: cardW * 1.5, height: cardH * 1.2 }]} />
        {winnerPoster ? (
          <Animated.View pointerEvents="none" style={[styles.bloom, { top: centreY - cardH * 0.62, left: width / 2 - cardW * 0.62, width: cardW * 1.24, height: cardH * 1.24 }, bloomStyle]}>
            <Image source={small(winnerPoster)} cachePolicy={imageCache} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} transition={0} />
          </Animated.View>
        ) : null}

        <View pointerEvents="none" style={[styles.strip, { top: centreY - cardH / 2, height: cardH }]}>
          {plan.strip.map((filmIndex, slot) => (
            <ReelPoster key={slot} slot={slot} len={plan.len} film={films[filmIndex]} x={x} speed={speed} land={land}
              cardW={cardW} cardH={cardH} pitch={pitch} centreX={width / 2} />
          ))}
        </View>

        {/* The fixed marker: a small lit notch above and below the centre. */}
        <Animated.View pointerEvents="none" style={[styles.notch, { top: centreY - cardH / 2 - 18, left: width / 2 - 2 }, markerStyle]} />
        <Animated.View pointerEvents="none" style={[styles.notch, { top: centreY + cardH / 2 + 6, left: width / 2 - 2 }, markerStyle]} />

        {reduced ? null : (
          <Animated.Text style={[type.footnote, styles.hint, { bottom: Math.max(insets.bottom, space.lg) + space.xl }, hintStyle]}>
            Tap to skip
          </Animated.Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

/**
 * One place on the looped strip. Its distance from the marker is worked out modulo the loop, so
 * a handful of views carry an endless reel. Away from the centre posters shrink, dim and blur
 * (pre-blurred copies cross-faded, opacity only, for 120Hz); at speed everything smears a little.
 */
function ReelPoster({ slot, len, film, x, speed, land, cardW, cardH, pitch, centreX }: {
  slot: number; len: number; film: ReelFilm | undefined; x: SharedValue<number>; speed: SharedValue<number>;
  land: SharedValue<number>; cardW: number; cardH: number; pitch: number; centreX: number;
}) {
  const card = useAnimatedStyle(() => {
    let d = (((slot - x.get()) % len) + len) % len;
    if (d > len / 2) d -= len;
    const a = Math.abs(d);
    const lift = interpolate(a, [0, 0.5], [1, 0], 'clamp') * land.get();
    return {
      opacity: interpolate(a, [0, 1, 2, 2.6], [1, 0.62, 0.3, 0], 'clamp'),
      transform: [
        { translateX: centreX - cardW / 2 + d * pitch },
        { scale: interpolate(a, [0, 1, 2], [1, 0.86, 0.76], 'clamp') + 0.05 * lift },
      ],
    };
  });
  const softBlur = useAnimatedStyle(() => {
    let d = (((slot - x.get()) % len) + len) % len;
    if (d > len / 2) d -= len;
    const byDistance = interpolate(Math.abs(d), [0.06, 0.9], [0, 1], 'clamp');
    const bySpeed = interpolate(speed.get(), [4, 14], [0, 0.85], 'clamp');
    return { opacity: Math.max(byDistance, bySpeed) };
  });
  const deepBlur = useAnimatedStyle(() => {
    let d = (((slot - x.get()) % len) + len) % len;
    if (d > len / 2) d -= len;
    return { opacity: interpolate(Math.abs(d), [1, 1.9], [0, 1], 'clamp') };
  });
  const rim = useAnimatedStyle(() => {
    let d = (((slot - x.get()) % len) + len) % len;
    if (d > len / 2) d -= len;
    return { opacity: interpolate(Math.abs(d), [0, 0.5], [0.35 + 0.65 * land.get(), 0], 'clamp') };
  });

  const poster = film?.poster ?? null;
  return (
    <Animated.View style={[styles.card, { width: cardW, height: cardH }, card]}>
      <Animated.View style={[styles.rim, { width: cardW, height: cardH }, rim]} />
      <View style={[styles.face, { width: cardW, height: cardH }]}>
        {poster ? (
          <>
            <Image source={poster} cachePolicy={imageCache} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />
            <Animated.View style={[StyleSheet.absoluteFill, softBlur]}>
              <Image source={small(poster)} cachePolicy={imageCache} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={7} transition={0} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, deepBlur]}>
              <Image source={small(poster)} cachePolicy={imageCache} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={16} transition={0} />
            </Animated.View>
          </>
        ) : (
          <View style={styles.noPoster}>
            <Text style={[type.headline, { textAlign: 'center' }]} numberOfLines={3}>{film?.title}</Text>
          </View>
        )}
      </View>
    </Animated.View>
  );
}

/** If the reel ever fails, the winner is simply chosen at once: never a dead end. */
export class SafeReel extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error('[party] Shuffle reel failed, choosing the winner at once', error);
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const styles = StyleSheet.create({
  room: { backgroundColor: colors.backgroundDeep, zIndex: 20 },
  header: { position: 'absolute', left: space.xl, right: space.xl, alignItems: 'center', gap: space.sm },
  eyebrow: { color: colors.warmLight },
  title: { textAlign: 'center', color: colors.text },
  strip: { position: 'absolute', left: 0, right: 0 },
  card: { position: 'absolute', left: 0, top: 0 },
  face: { borderRadius: radius.poster, overflow: 'hidden', backgroundColor: colors.surface },
  rim: { position: 'absolute', borderRadius: radius.poster, backgroundColor: colors.backgroundDeep, ...shadow.rim },
  noPoster: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.md },
  centreGlow: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,201,120,0.10)', ...shadow.glow(colors.warmLight, 0.35) },
  bloom: { position: 'absolute', borderRadius: radius.lg, overflow: 'hidden' },
  notch: { position: 'absolute', width: 4, height: 12, borderRadius: 2, backgroundColor: colors.primaryFill, ...shadow.rim },
  hint: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
});
