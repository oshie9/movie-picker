import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { colors, GlassSurface, haptics, imageCache, PressableScale, prefetchImages, shadow, space, spring, type } from '@/design';

import type { Pick } from './engine';
import { filmFacts, formatRuntime, type Facts } from './facts';

export type QueueChoice = 'pass' | 'save' | 'seen';

const GREEN = colors.success;
const RED = colors.danger;
const BLUE = '#64D2FF';
const WARM = colors.warmLight;
const RADIUS = 26;
/** Active card, two behind it, one waiting unseen. */
const LAYERS = 4;
/** Where each card rests: 0 is the active card; 1 and 2 sit behind, smaller, peeking out below. */
const SLOTS = [
  { y: 0, scale: 1, opacity: 1, dim: 0 },
  { y: 16, scale: 0.94, opacity: 1, dim: 0.45 },
  { y: 30, scale: 0.88, opacity: 0.85, dim: 0.65 },
  { y: 30, scale: 0.84, opacity: 0, dim: 0.75 },
];

export type DeckLabels = { save: string; saveIcon: SFSymbol; seen: string };

/**
 * The Discovery Queue deck: a big poster card, swipe right to save (Watchlist), left to pass, up for
 * Seen It. Party's springs and haptics. Every touch and frame runs on the UI thread; which card is on top
 * is tracked there too (`stack`), so the next card is live the instant one leaves. Tap the card for Details.
 */
export function QueueDeck({ films, labels, onChoose, onOpen, onSurprise }: {
  /** Films still to swipe, top card first. */
  films: Pick[];
  labels: DeckLabels;
  onChoose: (film: Pick, choice: QueueChoice) => void;
  onOpen: (film: Pick) => void;
  /** Surprise Me; hidden when there aren't two films to choose between. */
  onSurprise?: () => void;
}) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [box, setBox] = useState({ width: 0, height: 0 });

  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const press = useSharedValue(0);
  const armed = useSharedValue(0);
  const busy = useSharedValue(false);
  const intro = useSharedValue(0);
  useEffect(() => { intro.set(withDelay(60, withSpring(1, { damping: 22, stiffness: 150, mass: 1 }))); }, [intro]);

  const ids = films.map((f) => f.tmdbId);
  const stack = useSharedValue<number[]>(ids);
  const keys = ids.join('|');
  useEffect(() => {
    stack.set(keys ? keys.split('|').map(Number) : []);
    busy.set(false);
  }, [keys, stack, busy]);

  // The next three films are loaded before they're needed: posters and their facts.
  const upcoming = films.slice(1, 4);
  const upKey = upcoming.map((f) => f.tmdbId).join('|');
  useEffect(() => {
    const posters = upcoming.map((f) => f.poster).filter((p): p is string => !!p);
    if (posters.length) prefetchImages(posters);
    upcoming.forEach((f) => { filmFacts(f.tmdbId).catch(() => {}); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upKey]);

  const byId = (id: number) => films.find((f) => f.tmdbId === id);
  const commit = (id: number, choice: QueueChoice) => {
    const film = byId(id);
    if (film) onChoose(film, choice);
  };
  const open = (id: number) => {
    const film = byId(id);
    if (film) onOpen(film);
  };
  const tick = () => haptics.select();
  const feel = (choice: QueueChoice) => {
    if (choice === 'save') haptics.success();
    else if (choice === 'seen') haptics.commit();
    else haptics.press();
  };

  // Poster card: as large as fits at 2:3.
  const cardW = Math.max(0, Math.min(box.width, ((box.height - SLOTS[2].y - 8) * 2) / 3));
  const cardH = cardW * 1.5;
  const threshold = screenW * 0.24;
  const upThreshold = Math.max(90, cardH * 0.22);

  const fling = (choice: QueueChoice, velocity: number) => {
    'worklet';
    if (busy.value || stack.value.length === 0) return;
    busy.set(true);
    armed.set(0);
    const id = stack.value[0];
    const speed = Math.min(Math.abs(velocity), 4000);
    const duration = Math.max(170, 300 - speed / 25);
    scheduleOnRN(feel, choice);
    const done = (finished?: boolean) => {
      'worklet';
      if (!finished) return;
      stack.set(stack.value.slice(1));
      dragX.set(0);
      dragY.set(0);
      scheduleOnRN(commit, id, choice);
    };
    if (choice === 'seen') {
      dragX.set(withTiming(dragX.value * 0.6, { duration }));
      dragY.set(withTiming(-screenH, { duration: duration + 40, easing: Easing.out(Easing.cubic) }, done));
    } else {
      const dir = choice === 'pass' ? -1 : 1;
      dragY.set(withTiming(dragY.value + 30, { duration }));
      dragX.set(withTiming(dir * screenW * 1.3, { duration, easing: Easing.out(Easing.cubic) }, done));
    }
  };

  const pan = usePanGesture({
    minDistance: 8,
    onBegin: () => {
      'worklet';
      if (!busy.value) press.set(withSpring(1, spring.press));
    },
    onUpdate: (e) => {
      'worklet';
      if (busy.value) return;
      dragX.set(e.translationX);
      // Up follows the finger; down only gives a little.
      dragY.set(e.translationY < 0 ? e.translationY : e.translationY * 0.2);
      const over = Math.abs(e.translationX) > threshold || (-e.translationY > upThreshold && -e.translationY > Math.abs(e.translationX)) ? 1 : 0;
      if (over !== armed.value) {
        armed.set(over);
        if (over) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (busy.value) return;
      const up = -e.translationY > Math.abs(e.translationX) && (-e.translationY > upThreshold || e.velocityY < -1000);
      if (up) fling('seen', e.velocityY);
      else if (e.translationX > threshold || e.velocityX > 900) fling('save', e.velocityX);
      else if (e.translationX < -threshold || e.velocityX < -900) fling('pass', e.velocityX);
      else {
        armed.set(0);
        dragX.set(withSpring(0, { ...spring.gentle, velocity: e.velocityX }));
        dragY.set(withSpring(0, { ...spring.gentle, velocity: e.velocityY }));
      }
    },
    onFinalize: () => {
      'worklet';
      press.set(withSpring(0, spring.press));
    },
  });
  const tap = useTapGesture({
    onActivate: () => {
      'worklet';
      if (!busy.value && stack.value.length) scheduleOnRN(open, stack.value[0]);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  // The buttons lean into the swipe.
  const passBtn = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(dragX.value, [-threshold, 0], [1.12, 1], 'clamp') }] }));
  const saveBtn = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(dragX.value, [0, threshold], [1, 1.12], 'clamp') }] }));
  const seenBtn = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(-dragY.value, [0, upThreshold], [1, 1.14], 'clamp') }] }));

  const tapButton = (choice: QueueChoice) => scheduleOnUI(fling, choice, 0);
  const layers = films.slice(0, LAYERS).reverse();
  const top = films[0];

  return (
    <View style={styles.wrap}>
      <View style={styles.stage} onLayout={(e: LayoutChangeEvent) => setBox(e.nativeEvent.layout)}>
        {cardW > 0 ? (
          <GestureDetector gesture={gesture}>
            <View style={[styles.hit, { width: box.width, height: box.height }]}
              accessible accessibilityRole="button" accessibilityLabel={top ? `${top.title}. Swipe right for ${labels.save}, left to pass, up for ${labels.seen}. Tap for details.` : undefined}>
              {layers.map((film) => (
                <Card key={film.tmdbId} film={film} width={cardW} height={cardH} screenW={screenW} threshold={threshold} upThreshold={upThreshold}
                  stack={stack} dragX={dragX} dragY={dragY} press={press} intro={intro} labels={labels} />
              ))}
            </View>
          </GestureDetector>
        ) : null}
      </View>

      <View style={styles.buttons}>
        <RoundButton icon="shuffle" label="Surprise" small onPress={onSurprise} disabled={!onSurprise} />
        <Animated.View style={passBtn}>
          <RoundButton icon="xmark" label="Pass" onPress={() => tapButton('pass')} />
        </Animated.View>
        <Animated.View style={saveBtn}>
          <RoundButton icon={labels.saveIcon} label={labels.save} primary onPress={() => tapButton('save')} />
        </Animated.View>
        <Animated.View style={seenBtn}>
          <RoundButton icon="eye" label={labels.seen} small onPress={() => tapButton('seen')} />
        </Animated.View>
      </View>
    </View>
  );
}

function RoundButton({ icon, label, onPress, primary, small, disabled }: {
  icon: SFSymbol; label: string; onPress?: () => void; primary?: boolean; small?: boolean; disabled?: boolean;
}) {
  const s = small ? 48 : 64;
  return (
    <View style={[styles.btnCol, disabled && styles.off]}>
      <PressableScale onPress={onPress} disabled={disabled} haptic={null} accessibilityRole="button" accessibilityLabel={label}
        style={[styles.round, { width: s, height: s, borderRadius: s / 2 }, primary && styles.primary]}>
        {primary ? null : <GlassSurface intensity={40} style={[StyleSheet.absoluteFill, { borderRadius: s / 2 }]} />}
        <SymbolView name={icon} size={small ? 19 : 26} weight={primary ? 'semibold' : 'regular'} tintColor={primary ? colors.onPrimary : colors.text} />
      </PressableScale>
      <Text style={styles.btnLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** One film in the deck. Its place (active, behind, waiting) is worked out on the UI thread. */
function Card({ film, width, height, screenW, threshold, upThreshold, stack, dragX, dragY, press, intro, labels }: {
  film: Pick; width: number; height: number; screenW: number; threshold: number; upThreshold: number;
  stack: SharedValue<number[]>; dragX: SharedValue<number>; dragY: SharedValue<number>;
  press: SharedValue<number>; intro: SharedValue<number>; labels: DeckLabels;
}) {
  const id = film.tmdbId;

  const frame = useAnimatedStyle(() => {
    const role = stack.value.indexOf(id);
    if (role < 0) return { opacity: 0, transform: [{ translateX: screenW * 2 }] };
    const g = intro.value;
    if (role === 0) {
      const a = Math.min(Math.hypot(dragX.value, dragY.value) / screenW, 1);
      return {
        opacity: Math.min(1, g * 1.6),
        transform: [
          { translateX: dragX.value },
          { translateY: dragY.value + (1 - g) * 60 },
          { rotate: `${(dragX.value / screenW) * 11}deg` },
          { scale: (1 - press.value * 0.025 - a * 0.03) * (0.72 + 0.28 * g) },
        ],
      };
    }
    // Cards behind move one place forward as the active card leaves.
    const a = Math.min(Math.hypot(dragX.value, dragY.value) / (screenW * 0.8), 1);
    const from = SLOTS[Math.min(role, LAYERS - 1)];
    const to = SLOTS[role - 1];
    const mix = (p: number, q: number) => p + (q - p) * a;
    const sc = mix(from.scale, to.scale);
    return {
      opacity: mix(from.opacity, to.opacity) * Math.min(1, g * 1.4),
      // Scale from the centre, then push down so the card peeks out below the one in front.
      transform: [{ translateY: (mix(from.y, to.y) + (height * (1 - sc)) / 2) * g + (1 - g) * 60 }, { scale: sc }],
    };
  });

  const dim = useAnimatedStyle(() => {
    const role = stack.value.indexOf(id);
    if (role <= 0) return { opacity: 0 };
    const a = Math.min(Math.hypot(dragX.value, dragY.value) / (screenW * 0.8), 1);
    const from = SLOTS[Math.min(role, LAYERS - 1)].dim;
    return { opacity: from + (SLOTS[role - 1].dim - from) * a };
  });

  const isTop = () => {
    'worklet';
    return stack.value[0] === id;
  };
  // Light around the card: warm at rest, green / red / blue as it heads off.
  const warm = useAnimatedStyle(() => {
    const role = stack.value.indexOf(id);
    const a = Math.min(Math.hypot(dragX.value, dragY.value) / screenW, 1);
    return { opacity: (role === 0 ? 1 - a * 0.7 : role === 1 ? a : 0) * 0.8 };
  });
  const right = useAnimatedStyle(() => ({ opacity: isTop() ? interpolate(dragX.value, [20, threshold], [0, 1], 'clamp') : 0 }));
  const left = useAnimatedStyle(() => ({ opacity: isTop() ? interpolate(dragX.value, [-threshold, -20], [1, 0], 'clamp') : 0 }));
  const up = useAnimatedStyle(() => {
    const o = isTop() && -dragY.value > Math.abs(dragX.value) ? interpolate(-dragY.value, [20, upThreshold], [0, 1], 'clamp') : 0;
    return { opacity: o };
  });

  const shape = { width, height, borderRadius: RADIUS };
  return (
    <Animated.View style={[styles.card, shape, frame]} pointerEvents="none">
      <Animated.View style={[styles.glow, shape, { shadowColor: WARM }, warm]} />
      <Animated.View style={[styles.glow, shape, { shadowColor: GREEN }, right]} />
      <Animated.View style={[styles.glow, shape, { shadowColor: RED }, left]} />
      <Animated.View style={[styles.glow, shape, { shadowColor: BLUE }, up]} />
      <View style={[styles.face, shape]}>
        <CardFace film={film} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dim]} />
        <Stamp style={[styles.stampLeft, right]} color={GREEN} icon={labels.saveIcon} text={labels.save} />
        <Stamp style={[styles.stampRight, left]} color={RED} icon="xmark" text="Pass" />
        <Stamp style={[styles.stampTop, up]} color={BLUE} icon="eye.fill" text={labels.seen} />
      </View>
    </Animated.View>
  );
}

function Stamp({ style, color, icon, text }: { style: object; color: string; icon: SFSymbol; text: string }) {
  return (
    <Animated.View style={[styles.stamp, { borderColor: color }, style]}>
      <SymbolView name={icon} size={16} weight="bold" tintColor={color} />
      <Text style={[styles.stampText, { color }]}>{text.toUpperCase()}</Text>
    </Animated.View>
  );
}

function CardFace({ film }: { film: Pick }) {
  const [facts, setFacts] = useState<Facts | null>(null);
  useEffect(() => {
    let live = true;
    filmFacts(film.tmdbId).then((f) => { if (live) setFacts(f); }).catch(() => {});
    return () => { live = false; };
  }, [film.tmdbId]);

  const runtime = film.runtime ?? facts?.runtime ?? null;
  const logline = film.logline ?? facts?.logline ?? null;
  const meta = [film.year, formatRuntime(runtime), film.genres[0], facts?.certification].filter(Boolean).join('  ·  ');
  return (
    <>
      {film.poster ? (
        <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy={imageCache} transition={200} recyclingKey={String(film.tmdbId)} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.noArt]}><Text style={[type.title2, styles.center]}>{film.title}</Text></View>
      )}
      <LinearGradient colors={['rgba(255,255,255,0.12)', 'rgba(255,255,255,0)']} locations={[0, 0.25]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(8,8,10,0)', 'rgba(8,8,10,0.55)', 'rgba(8,8,10,0.94)']} locations={[0.35, 0.6, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>{film.title}</Text>
        {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
        {logline ? <Text style={styles.logline} numberOfLines={3}>{logline}</Text> : null}
        <View style={styles.whyRow}>
          <SymbolView name="sparkles" size={12} weight="bold" tintColor={colors.accent} />
          <Text style={styles.why} numberOfLines={2}>{film.why}</Text>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  stage: { flex: 1 },
  hit: { alignItems: 'center', justifyContent: 'flex-start', paddingTop: 4 },
  card: { position: 'absolute', top: 4 },
  glow: { position: 'absolute', backgroundColor: colors.backgroundDeep, shadowOpacity: 0.75, shadowRadius: 24, shadowOffset: { width: 0, height: 0 } },
  face: { overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  dim: { backgroundColor: colors.backgroundDeep },
  noArt: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  center: { textAlign: 'center', padding: space.lg },
  info: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, paddingBottom: space.lg + 2, gap: 5 },
  title: { ...type.title1, fontWeight: '800', letterSpacing: -0.2 },
  meta: { ...type.footnote, fontWeight: '600', color: colors.metaOnArt },
  logline: { ...type.footnote, color: colors.textOnArt },
  whyRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  why: { ...type.caption, color: colors.accent, flexShrink: 1 },
  stamp: {
    position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 12, borderWidth: 2, backgroundColor: 'rgba(8,8,10,0.45)',
  },
  stampText: { fontSize: 17, fontWeight: '800', letterSpacing: 1.2 },
  stampLeft: { top: 22, left: 18, transform: [{ rotate: '-10deg' }] },
  stampRight: { top: 22, right: 18, transform: [{ rotate: '10deg' }] },
  stampTop: { top: 22, alignSelf: 'center' },
  buttons: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 18, paddingTop: space.md },
  btnCol: { alignItems: 'center', gap: 6, minWidth: 64 },
  off: { opacity: 0.35 },
  round: { alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.primaryFill, ...shadow.glow(colors.warmLight, 0.45) },
  btnLabel: { ...type.caption, color: colors.textSecondary },
});
