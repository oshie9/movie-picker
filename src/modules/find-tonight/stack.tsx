import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, easeOut, haptics, imageCache, shadow, space, spring, type } from '@/design';

import type { Pick } from './engine';
import { filmFacts, formatRuntime, type Facts } from './facts';

/** How far each card behind peeks out above the one in front (Wallet). */
const PEEK = 14;
export const STACK_PEEK = PEEK * 2;
const RADIUS = 28;

export type LeaveDir = -1 | 1;

/**
 * Wallet-style stack of picks: the front card whole, the next two peeking above it, smaller and dimmer.
 * Drag the front card sideways (or tap Not This One) and it flies off while the next one springs
 * forward. Tap the front card for Details. Every move runs on the UI thread.
 */
export function PickStack({ picks, width, height, leaving, onSwipeAway, onOpen }: {
  /** The front three (plus the one leaving, first). */
  picks: Pick[];
  width: number;
  height: number;
  /** The card flying off, and which way. */
  leaving: { tmdbId: number; dir: LeaveDir } | null;
  onSwipeAway: (dir: LeaveDir) => void;
  onOpen: () => void;
}) {
  const dragX = useSharedValue(0);
  const armed = useSharedValue(0);
  const threshold = width * 0.28;

  const tick = () => haptics.select();
  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-20, 20],
    onUpdate: (e) => {
      'worklet';
      dragX.set(e.translationX);
      const over = Math.abs(e.translationX) > threshold ? 1 : 0;
      if (over !== armed.get()) {
        armed.set(over);
        if (over) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      armed.set(0);
      if (Math.abs(e.translationX) > threshold || Math.abs(e.velocityX) > 900) {
        scheduleOnRN(onSwipeAway, (e.translationX + e.velocityX * 0.1 > 0 ? 1 : -1) as LeaveDir);
      } else {
        dragX.set(withSpring(0, { ...spring.gentle, velocity: e.velocityX }));
      }
    },
  });
  const tap = useTapGesture({
    onActivate: () => {
      'worklet';
      scheduleOnRN(onOpen);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const staying = picks.filter((p) => p.tmdbId !== leaving?.tmdbId);
  // Only the front card follows the finger. Handed over after the leaving card has taken its position
  // (children's effects run first), so neither card jumps.
  const frontId = useSharedValue(staying[0]?.tmdbId ?? 0);
  const nextFront = staying[0]?.tmdbId ?? 0;
  useEffect(() => {
    if (frontId.get() === nextFront) return;
    dragX.set(0);
    frontId.set(nextFront);
  }, [nextFront, frontId, dragX]);
  // Back to front, so the front card draws last.
  const layers = picks.slice(0, 4).reverse();

  return (
    <GestureDetector gesture={gesture}>
      <View style={{ width, height: height + STACK_PEEK }} accessibilityRole="button" accessibilityLabel={staying[0] ? `${staying[0].title}. Details` : undefined}>
        {layers.map((p) => {
          const isLeaving = p.tmdbId === leaving?.tmdbId;
          const depth = isLeaving ? 0 : staying.indexOf(p);
          return (
            <StackCard key={p.tmdbId} pick={p} depth={depth} width={width} height={height} dragX={dragX} frontId={frontId}
              leaveDir={isLeaving ? leaving!.dir : 0} />
          );
        })}
      </View>
    </GestureDetector>
  );
}

function StackCard({ pick, depth, width, height, dragX, frontId, leaveDir }: {
  pick: Pick; depth: number; width: number; height: number; dragX: SharedValue<number>; frontId: SharedValue<number>; leaveDir: 0 | LeaveDir;
}) {
  // New cards arrive from behind the stack (depth 3, unseen) and spring into place.
  const d = useSharedValue(Math.max(depth, 2) + (depth >= 2 ? 1 : 0));
  const out = useSharedValue(0);
  const fromX = useSharedValue(0);
  const started = useSharedValue(0);

  useEffect(() => {
    d.set(withSpring(depth, spring.gentle));
  }, [depth, d]);

  useEffect(() => {
    if (!leaveDir) return;
    fromX.set(frontId.get() === pick.tmdbId ? dragX.get() : 0);
    started.set(1);
    out.set(withTiming(1, { duration: 380, easing: easeOut }));
  }, [leaveDir, dragX, frontId, fromX, started, out, pick.tmdbId]);

  const card = useAnimatedStyle(() => {
    const dv = d.get();
    const o = out.get();
    const drag = frontId.get() === pick.tmdbId ? dragX.get() : 0;
    const flying = started.get() === 1;
    const x = flying ? fromX.get() + (leaveDir * width * 1.35 - fromX.get()) * o : drag;
    return {
      opacity: interpolate(dv, [2, 3], [1, 0], Extrapolation.CLAMP) * (1 - o * 0.4),
      transform: [
        { translateY: STACK_PEEK - dv * PEEK + (flying ? 30 * o : Math.abs(drag) * 0.06) },
        { translateX: x },
        { rotate: `${(x / width) * 9}deg` },
        { scale: 1 - dv * 0.05 },
      ],
      zIndex: 10 - Math.round(dv),
    };
  });
  const dim = useAnimatedStyle(() => ({ opacity: interpolate(d.get(), [0, 1, 2], [0, 0.42, 0.62], Extrapolation.CLAMP) }));

  return (
    <Animated.View style={[styles.cardWrap, shadow.card, { width, height }, card]} pointerEvents="none">
      <View style={[styles.card, { width, height }]}>
        <CardFace pick={pick} width={width} height={height} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dim]} />
      </View>
    </Animated.View>
  );
}

function CardFace({ pick, width, height }: { pick: Pick; width: number; height: number }) {
  const [facts, setFacts] = useState<Facts | null>(null);
  useEffect(() => {
    let live = true;
    filmFacts(pick.tmdbId).then((f) => { if (live) setFacts(f); }).catch(() => {});
    return () => { live = false; };
  }, [pick.tmdbId]);

  const runtime = pick.runtime ?? facts?.runtime ?? null;
  const logline = pick.logline ?? facts?.logline ?? null;
  const meta = [pick.year, formatRuntime(runtime), pick.genres[0], facts?.certification].filter(Boolean).join(' · ');

  const posterH = Math.round(height * 0.52);
  const posterW = Math.round(posterH * (2 / 3));
  const art = pick.poster ?? pick.backdrop;
  return (
    <>
      {art ? <Image source={art.replace(/\/w\d+\//, '/w185/')} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} cachePolicy={imageCache} transition={250} /> : null}
      <LinearGradient colors={['rgba(11,11,13,0.35)', 'rgba(11,11,13,0.72)', 'rgba(11,11,13,0.94)']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(255,255,255,0.10)', 'rgba(255,255,255,0)']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
      <View style={styles.body}>
        <View style={[styles.posterLight, shadow.glow(colors.warmLight, 0.35), { width: posterW, height: posterH }]}>
          <View style={styles.poster}>
            {pick.poster ? <Image source={pick.poster} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy={imageCache} transition={250} /> : (
              <Text style={[type.headline, styles.center]} numberOfLines={4}>{pick.title}</Text>
            )}
            <LinearGradient colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
          </View>
        </View>
        <View style={[styles.words, { width: width - space.xl * 2 }]}>
          <Text style={[type.title2, styles.title]} numberOfLines={2}>{pick.title}</Text>
          {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
          {logline ? <Text style={styles.logline} numberOfLines={2}>{logline}</Text> : null}
          <View style={styles.whyRow}>
            <SymbolView name="sparkles" size={12} weight="bold" tintColor={colors.accent} />
            <Text style={styles.why} numberOfLines={2}>{pick.why}</Text>
          </View>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  cardWrap: { position: 'absolute', top: 0, left: 0, borderRadius: RADIUS },
  card: { borderRadius: RADIUS, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  dim: { backgroundColor: colors.backgroundDeep },
  body: { flex: 1, alignItems: 'center', paddingTop: space.xl },
  posterLight: { borderRadius: 14 },
  poster: { flex: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.surfaceRaised, justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  center: { textAlign: 'center', padding: space.md },
  words: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  title: { textAlign: 'center', fontWeight: '800' },
  meta: { ...type.footnote, fontWeight: '600', color: colors.metaOnArt, textAlign: 'center' },
  logline: { ...type.footnote, color: colors.textOnArt, textAlign: 'center' },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, maxWidth: '100%' },
  why: { ...type.caption, color: colors.accent, flexShrink: 1 },
});
