import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, FadeIn, interpolate, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue,
  withSequence, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AmbientGlow, colors, haptics, imageCache, prefetchImages, radius, shadow, space, spring, type } from '@/design';

export type ReelFilm = { key: number; poster: string | null; title: string };

const TIP = 0.1;
const EASE_POWER = 2.6;
const TICK_GAP_MS = 70;
const small = (url: string) => url.replace(/\/w\d+\//, '/w185/');

/**
 * Surprise Me: a short Shuffle reel (the same feel as Party's, about 2.5 seconds). The picks rush under
 * a lit marker, slow with ticks that grow, tip past and spring back onto the chosen film, which lifts
 * and blooms with a thud. Tap to skip. Reduce Motion: a quick fade onto the film.
 */
export function SurpriseReel({ films, winner, onDone }: { films: ReelFilm[]; winner: number; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const cardW = Math.round(width * 0.46);
  const cardH = Math.round(cardW * 1.5);
  const pitch = cardW + 16;

  const [plan] = useState(() => {
    const reps = Math.max(1, Math.ceil(8 / films.length));
    const strip = Array.from({ length: reps }, () => films.map((_, i) => i)).flat();
    const len = strip.length;
    const laps = 2;
    return { strip, len, target: winner + laps * len, duration: 2300 + Math.random() * 400 };
  });

  const x = useSharedValue(0);
  const speed = useSharedValue(0);
  const lastX = useSharedValue(0);
  const lastTick = useSharedValue(0);
  const lastSlot = useSharedValue(0);
  const ticking = useSharedValue(true);
  const land = useSharedValue(0);
  const bloom = useSharedValue(0);
  const shown = useSharedValue(0);
  const [landed, setLanded] = useState(false);
  const finished = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => { prefetchImages(films.flatMap((f) => (f.poster ? [f.poster] : []))); }, [films]);

  const onLand = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    haptics.thud();
    setLanded(true);
    timer.current = setTimeout(onDone, 850);
  }, [onDone]);

  const tick = useCallback((v: number) => {
    if (v > 7) haptics.select();
    else if (v > 2.5) haptics.press();
    else haptics.commit();
  }, []);

  const settle = useCallback(() => {
    'worklet';
    ticking.set(false);
    x.set(withSpring(plan.target, spring.gentle));
    land.set(withSpring(1, spring.bouncy));
    bloom.set(withSequence(withTiming(1, { duration: 220 }), withTiming(0.55, { duration: 700 })));
    scheduleOnRN(onLand);
  }, [plan.target, x, land, bloom, ticking, onLand]);

  useFrameCallback((frame) => {
    const dt = frame.timeSincePreviousFrame ?? 16;
    const cur = x.get();
    speed.set(speed.get() * 0.7 + ((Math.abs(cur - lastX.get()) * 1000) / Math.max(dt, 1)) * 0.3);
    lastX.set(cur);
    const slot = Math.floor(cur + 0.5);
    if (slot !== lastSlot.get()) {
      lastSlot.set(slot);
      if (ticking.get() && frame.timestamp - lastTick.get() >= TICK_GAP_MS) {
        lastTick.set(frame.timestamp);
        scheduleOnRN(tick, speed.get());
      }
    }
  });

  useEffect(() => {
    shown.set(withTiming(1, { duration: 220 }));
    if (reduced) {
      x.set(plan.target);
      lastX.set(plan.target);
      lastSlot.set(plan.target);
      ticking.set(false);
      const t = setTimeout(() => { land.set(withSpring(1, spring.snappy)); bloom.set(withTiming(0.55, { duration: 400 })); onLand(); }, 350);
      return () => clearTimeout(t);
    }
    x.set(withTiming(plan.target + TIP, { duration: plan.duration, easing: Easing.out(Easing.poly(EASE_POWER)) }, (done) => {
      if (done) settle();
    }));
    return () => cancelAnimation(x);
    // Runs once: the plan is fixed for the life of the reel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => {
    if (reduced || finished.current) return;
    cancelAnimation(x);
    const from = Math.max(x.get(), plan.target - 2.2);
    x.set(from);
    lastX.set(from);
    x.set(withTiming(plan.target + TIP, { duration: 700, easing: Easing.out(Easing.cubic) }, (done) => { if (done) settle(); }));
  };

  const centreY = insets.top + (height - insets.top - insets.bottom) * 0.46;
  const room = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const bloomStyle = useAnimatedStyle(() => ({ opacity: bloom.get() * 0.9, transform: [{ scale: 1 + 0.2 * bloom.get() }] }));
  const winnerPoster = films[winner]?.poster ?? null;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.room, room]}>
      {landed ? <AmbientGlow image={winnerPoster} strength={0.55} /> : null}
      <Pressable style={StyleSheet.absoluteFill} onPress={skip} accessibilityRole="button"
        accessibilityLabel={landed ? `${films[winner]?.title ?? 'Film'} chosen` : 'Shuffling. Tap to skip.'}>
        <View style={[styles.header, { top: insets.top + 56 }]}>
          <Text style={[type.eyebrow, styles.eyebrow]}>SURPRISE ME</Text>
          {landed ? (
            <Animated.Text entering={FadeIn.duration(300)} style={[type.title2, styles.title]} numberOfLines={2}>{films[winner]?.title}</Animated.Text>
          ) : <Text style={[type.headline, styles.title]}>Leaving it to chance…</Text>}
        </View>
        {winnerPoster ? (
          <Animated.View pointerEvents="none" style={[styles.bloom, { top: centreY - cardH * 0.6, left: width / 2 - cardW * 0.6, width: cardW * 1.2, height: cardH * 1.2 }, bloomStyle]}>
            <Image source={small(winnerPoster)} cachePolicy={imageCache} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} transition={0} />
          </Animated.View>
        ) : null}
        <View pointerEvents="none" style={[styles.strip, { top: centreY - cardH / 2, height: cardH }]}>
          {plan.strip.map((filmIndex, slot) => (
            <ReelPoster key={slot} slot={slot} len={plan.len} film={films[filmIndex]} x={x} speed={speed} land={land}
              cardW={cardW} cardH={cardH} pitch={pitch} centreX={width / 2} />
          ))}
        </View>
        <View pointerEvents="none" style={[styles.notch, { top: centreY - cardH / 2 - 18, left: width / 2 - 2 }]} />
        <View pointerEvents="none" style={[styles.notch, { top: centreY + cardH / 2 + 6, left: width / 2 - 2 }]} />
      </Pressable>
    </Animated.View>
  );
}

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
      opacity: interpolate(a, [0, 1, 2, 2.6], [1, 0.6, 0.28, 0], 'clamp'),
      transform: [{ translateX: centreX - cardW / 2 + d * pitch }, { scale: interpolate(a, [0, 1, 2], [1, 0.86, 0.76], 'clamp') + 0.05 * lift }],
    };
  });
  const blur = useAnimatedStyle(() => {
    let d = (((slot - x.get()) % len) + len) % len;
    if (d > len / 2) d -= len;
    return { opacity: Math.max(interpolate(Math.abs(d), [0.06, 0.9], [0, 1], 'clamp'), interpolate(speed.get(), [4, 14], [0, 0.85], 'clamp')) };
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
            <Animated.View style={[StyleSheet.absoluteFill, blur]}>
              <Image source={small(poster)} cachePolicy={imageCache} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={8} transition={0} />
            </Animated.View>
          </>
        ) : (
          <View style={styles.noPoster}><Text style={[type.headline, { textAlign: 'center' }]} numberOfLines={3}>{film?.title}</Text></View>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  room: { backgroundColor: colors.backgroundDeep, zIndex: 50 },
  header: { position: 'absolute', left: space.xl, right: space.xl, alignItems: 'center', gap: space.sm },
  eyebrow: { color: colors.warmLight },
  title: { textAlign: 'center', color: colors.text },
  strip: { position: 'absolute', left: 0, right: 0 },
  card: { position: 'absolute', left: 0, top: 0 },
  face: { borderRadius: radius.poster, overflow: 'hidden', backgroundColor: colors.surface },
  rim: { position: 'absolute', borderRadius: radius.poster, backgroundColor: colors.backgroundDeep, ...shadow.rim },
  noPoster: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.md },
  bloom: { position: 'absolute', borderRadius: radius.lg, overflow: 'hidden' },
  notch: { position: 'absolute', width: 4, height: 12, borderRadius: 2, backgroundColor: colors.primaryFill, ...shadow.rim },
});
