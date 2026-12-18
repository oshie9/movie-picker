import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  GestureDetector, GestureHandlerRootView, useExclusiveGestures, useLongPressGesture, usePanGesture, useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { AmbientGlow, colors, easeOut, GlassSurface, haptics, IconButton, imageCache, prefetchImages, radius, space, spring, type } from '@/design';

import { DetailsSheet, type DeckFilm } from '../../swipe-deck';
import { LockPill } from '../hold-button';
import { advance, byeOf, canUndo, championOf, currentMatch, roundName, undo, type Bracket } from './bracket';

const GAP = 14;
/** How long the chosen film holds the stage before the next match comes in. */
const SETTLE_MS = 560;

type Props = {
  bracket: Bracket;
  films: Map<string, DeckFilm>;
  onChange: (b: Bracket) => void;
  /** The final is locked in: the champion's key. */
  onChampion: (key: string) => void;
};

/**
 * Solo head-to-head: two posters, tap or swipe toward the one you'd rather watch. Winners go through,
 * rounds announce themselves (Quarter-finals, Semi-finals), and the final is the last two posters side
 * by side with a Lock It button. All motion is calm (spring.calm, ease-out): no bounce.
 */
export function HeadToHead({ bracket, films, onChange, onChampion }: Props) {
  const insets = useSafeAreaInsets();
  const match = currentMatch(bracket);
  const [info, setInfo] = useState<DeckFilm | null>(null);
  const [glow, setGlow] = useState<string | null>(null);
  const n = bracket.round.length;
  const final = n === 2;
  const bye = byeOf(bracket);

  // Warm every poster in the bracket once, so no match ever waits on artwork.
  useEffect(() => {
    prefetchImages(bracket.seeds.flatMap((k) => [films.get(k)?.poster, films.get(k)?.backdrop]).filter((u): u is string => !!u));
    // Only once per bracket.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bracket.seeds.join('|')]);

  // A short title card each time a round begins.
  const roundKey = bracket.round.join('|');
  // Each round is announced once (undo inside a round doesn't repeat it).
  const [seen, setSeen] = useState<string[]>([]);
  const byeFilm = bye ? films.get(bye)?.title : null;
  const card = n >= 2 && !seen.includes(roundKey) ? {
    id: roundKey,
    title: roundName(n),
    detail: final ? 'One left standing.' : byeFilm ? `${n} films · ${byeFilm} gets a bye.` : `${n} films · ${n / 2} matches.`,
  } : null;

  const pick = (key: string) => {
    setGlow(null);
    onChange(advance(bracket, key));
  };
  const back = () => { haptics.select(); onChange(undo(bracket)); };

  if (!match || championOf(bracket)) return null;
  const [a, b] = match.pair;
  const left = films.get(a);
  const right = films.get(b);
  if (!left || !right) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AmbientGlow image={glow ?? left.backdrop ?? left.poster} strength={0.5} />
      <View style={{ flex: 1, paddingTop: insets.top + 4, paddingBottom: Math.max(insets.bottom, 12) }}>
        <View style={styles.top}>
          <View style={styles.titleBox}>
            <Text style={styles.round}>{roundName(n)}</Text>
            <Text style={styles.count}>{final ? 'Your choice' : `Match ${match.index + 1} of ${match.total}`}</Text>
          </View>
          <IconButton icon="arrow.uturn.backward" accessibilityLabel="Undo last choice" onPress={back} haptic={null}
            disabled={!canUndo(bracket)} style={styles.undo} />
        </View>
        {!final ? <Pips total={match.total} done={match.index} /> : null}

        {final ? (
          <Final key={roundKey} top={left} bottom={right} onInfo={setInfo} onLight={setGlow} onLock={onChampion} />
        ) : (
          <Match key={`${a}|${b}`} left={left} right={right} onPick={pick} onInfo={setInfo} onLight={setGlow} />
        )}
      </View>
      {card ? <RoundCard key={card.id} title={card.title} detail={card.detail} onDone={() => setSeen((x) => [...x, card.id])} /> : null}
      <DetailsSheet film={info} plot={info?.overview ?? null} onClose={() => setInfo(null)} />
    </GestureHandlerRootView>
  );
}

/** One quiet pip per match in the round: played ones full, this one lit. */
function Pips({ total, done }: { total: number; done: number }) {
  return (
    <View style={styles.pips}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.pip, i < done && styles.pipDone, i === done && styles.pipNow]} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// A match: two posters side by side
// ---------------------------------------------------------------------------

function Match({ left, right, onPick, onInfo, onLight }: {
  left: DeckFilm; right: DeckFilm;
  onPick: (key: string) => void;
  onInfo: (film: DeckFilm) => void;
  onLight: (image: string | null) => void;
}) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [box, setBox] = useState(0);
  const posterW = Math.floor((width - 2 * space.lg - GAP) / 2);
  const posterH = Math.min(Math.round(posterW * 1.5), Math.max(0, box - 96));
  const w = Math.round(posterH / 1.5);
  const threshold = width * 0.2;

  const drag = useSharedValue(0);
  /** -1 left won, 1 right won, 0 still choosing. */
  const won = useSharedValue(0);
  const settle = useSharedValue(0);
  const enter = useSharedValue(0);
  const busy = useSharedValue(false);
  const armed = useSharedValue(0);

  useEffect(() => {
    enter.set(reduced ? withTiming(1, { duration: 250 }) : withSpring(1, spring.calm));
  }, [enter, reduced]);

  const light = (side: number) => onLight(side < 0 ? left.backdrop ?? left.poster : side > 0 ? right.backdrop ?? right.poster : null);
  const done = (side: number) => onPick(side < 0 ? left.key : right.key);
  const tick = () => haptics.select();

  const choose = (side: number) => {
    'worklet';
    if (busy.value) return;
    busy.set(true);
    won.set(side);
    armed.set(0);
    scheduleOnRN(haptics.commit);
    scheduleOnRN(light, side);
    drag.set(withTiming(0, { duration: 260, easing: easeOut }));
    // The winner glides in and holds the stage a moment, then the next pair comes in.
    settle.set(withTiming(1, { duration: SETTLE_MS, easing: easeOut }, (finished) => {
      if (finished) scheduleOnRN(done, side);
    }));
  };

  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-24, 24],
    onUpdate: (e) => {
      'worklet';
      if (busy.value) return;
      drag.set(e.translationX);
      const over = e.translationX > threshold ? 1 : e.translationX < -threshold ? -1 : 0;
      if (over !== armed.value) {
        armed.set(over);
        if (over) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (busy.value) return;
      if (e.translationX > threshold || e.velocityX > 800) choose(1);
      else if (e.translationX < -threshold || e.velocityX < -800) choose(-1);
      else {
        armed.set(0);
        drag.set(withSpring(0, { ...spring.calm, velocity: e.velocityX }));
      }
    },
  });

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setBox(e.nativeEvent.layout.height)}>
      {w > 0 ? (
        <GestureDetector gesture={pan}>
          <View style={styles.stage}>
            <View style={[styles.pair, { gap: GAP }]}>
              <Contender film={left} side={-1} width={w} height={posterH} drag={drag} won={won} settle={settle} enter={enter}
                threshold={threshold} onTap={() => scheduleOnUI(choose, -1)} onInfo={onInfo} />
              <Contender film={right} side={1} width={w} height={posterH} drag={drag} won={won} settle={settle} enter={enter}
                threshold={threshold} onTap={() => scheduleOnUI(choose, 1)} onInfo={onInfo} />
              <OrBadge drag={drag} won={won} enter={enter} />
            </View>
            <Hint />
          </View>
        </GestureDetector>
      ) : null}
    </View>
  );
}

function Contender({ film, side, width, height, drag, won, settle, enter, threshold, onTap, onInfo }: {
  film: DeckFilm; side: -1 | 1; width: number; height: number;
  drag: SharedValue<number>; won: SharedValue<number>; settle: SharedValue<number>; enter: SharedValue<number>;
  threshold: number;
  onTap: () => void;
  onInfo: (film: DeckFilm) => void;
}) {
  // How far the finger leans toward this film: 1 toward it, -1 away from it.
  const tap = useTapGesture({ onActivate: () => { 'worklet'; scheduleOnRN(onTap); } });
  const hold = useLongPressGesture({
    minDuration: 380,
    onActivate: () => { 'worklet'; scheduleOnRN(haptics.tap); scheduleOnRN(onInfo, film); },
  });
  const gesture = useExclusiveGestures(hold, tap);

  const card = useAnimatedStyle(() => {
    const lean = Math.max(-1, Math.min(1, (drag.value * side) / threshold));
    const mine = won.value === side ? 1 : 0;
    const lost = won.value !== 0 && !mine ? 1 : 0;
    const s = settle.value;
    const toward = Math.max(0, lean);
    const away = Math.max(0, -lean);
    // The winner glides to the centre of the stage; the other steps back into the dark.
    const centre = mine * s * -side * ((width + GAP) / 2);
    return {
      opacity: interpolate(enter.value, [0, 1], [0, 1]) * (1 - 0.4 * away) * (1 - lost * s),
      transform: [
        { translateX: drag.value * 0.12 + centre + side * (1 - enter.value) * 18 },
        { translateY: lost * s * 18 },
        { scale: (0.94 + 0.06 * enter.value) * (1 + 0.05 * toward - 0.04 * away) * (1 + mine * s * 0.08 - lost * s * 0.06) },
      ],
    };
  });
  const rim = useAnimatedStyle(() => {
    const lean = Math.max(0, Math.min(1, (drag.value * side) / threshold));
    const mine = won.value === side ? settle.value : 0;
    return { opacity: Math.max(lean * 0.8, mine) };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width }, card]} accessible accessibilityRole="button"
        accessibilityLabel={`${film.title}${film.year ? `, ${film.year}` : ''}`} accessibilityHint="Choose this film. Touch and hold for details.">
        <View style={{ width, height }}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rimGlow, rim]} />
          <View style={[styles.poster, { width, height }]}>
            {film.poster ? (
              <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover"
                transition={180} recyclingKey={film.key} />
            ) : <PosterFallback title={film.title} />}
          </View>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rimLine, rim]} />
        </View>
        <Text style={styles.filmTitle} numberOfLines={2}>{film.title}</Text>
        <Text style={styles.filmMeta} numberOfLines={1}>{[film.year, film.wildcard ? 'Wildcard' : null].filter(Boolean).join(' · ')}</Text>
      </Animated.View>
    </GestureDetector>
  );
}

function PosterFallback({ title }: { title: string }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.fallback]}>
      <Text style={styles.fallbackText} numberOfLines={4}>{title}</Text>
    </View>
  );
}

/** A small glass "or" between the two, fading as one of them is chosen. */
function OrBadge({ drag, won, enter }: { drag: SharedValue<number>; won: SharedValue<number>; enter: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    opacity: enter.value * (won.value ? 0 : 1) * interpolate(Math.abs(drag.value), [0, 80], [1, 0.4], 'clamp'),
    transform: [{ translateX: drag.value * 0.12 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.or, style]}>
      <GlassSurface intensity={40} style={styles.orGlass}>
        <Text style={styles.orText}>or</Text>
      </GlassSurface>
    </Animated.View>
  );
}

function Hint() {
  return (
    <View style={styles.hint}>
      <SymbolView name="chevron.left" size={11} weight="semibold" tintColor={colors.textTertiary} />
      <Text style={styles.hintText}>Tap or swipe toward the one you’d rather watch</Text>
      <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.textTertiary} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// The final: the last two as full posters side by side. Lean or tap to choose, then Lock It.
// (The old Wallet-pass final is gone; Match and this share the same poster, rim and lighting.)
// ---------------------------------------------------------------------------

function Final({ top, bottom, onInfo, onLight, onLock }: {
  top: DeckFilm; bottom: DeckFilm;
  onInfo: (film: DeckFilm) => void;
  onLight: (image: string | null) => void;
  onLock: (key: string) => void;
}) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [box, setBox] = useState(0);
  const [chosen, setChosen] = useState<-1 | 1 | null>(null);
  const posterW = Math.floor((width - 2 * space.lg - GAP) / 2);
  const posterH = Math.min(Math.round(posterW * 1.5), Math.max(0, box - 120));
  const w = Math.round(posterH / 1.5);
  const threshold = width * 0.2;

  const drag = useSharedValue(0);
  /** -1 left chosen, 1 right chosen, 0 not yet. Springs between them. */
  const sel = useSharedValue(0);
  const enter = useSharedValue(0);
  const fade = useSharedValue(1);
  const footer = useSharedValue(0);
  const armed = useSharedValue(0);

  useEffect(() => {
    enter.set(reduced ? withTiming(1, { duration: 250 }) : withSpring(1, spring.calm));
  }, [enter, reduced]);

  const choose = (side: -1 | 1) => {
    if (chosen === side) return;
    haptics.commit();
    setChosen(side);
    sel.set(reduced ? withTiming(side, { duration: 200 }) : withSpring(side, spring.calm));
    footer.set(withTiming(1, { duration: 360, easing: easeOut }));
    const f = side < 0 ? top : bottom;
    onLight(f.backdrop ?? f.poster);
  };
  const tick = () => haptics.select();

  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-24, 24],
    onUpdate: (e) => {
      'worklet';
      drag.set(e.translationX);
      const over = e.translationX > threshold ? 1 : e.translationX < -threshold ? -1 : 0;
      if (over !== armed.value) {
        armed.set(over);
        if (over) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.translationX > threshold || e.velocityX > 800) scheduleOnRN(choose, 1);
      else if (e.translationX < -threshold || e.velocityX < -800) scheduleOnRN(choose, -1);
      armed.set(0);
      drag.set(withSpring(0, { ...spring.calm, velocity: e.velocityX }));
    },
  });

  const lock = () => {
    if (chosen === null) return;
    const key = (chosen < 0 ? top : bottom).key;
    // Let go into darkness, then the Spotlight takes over.
    fade.set(withTiming(0, { duration: 520, easing: Easing.in(Easing.quad) }, (finished) => {
      if (finished) scheduleOnRN(onLock, key);
    }));
  };

  const page = useAnimatedStyle(() => ({ opacity: fade.value }));
  const foot = useAnimatedStyle(() => ({ opacity: footer.value, transform: [{ translateY: (1 - footer.value) * 12 }] }));

  return (
    <Animated.View style={[{ flex: 1 }, page]}>
      <View style={{ flex: 1 }} onLayout={(e) => setBox(e.nativeEvent.layout.height)}>
        {w > 0 ? (
          <GestureDetector gesture={pan}>
            <View style={styles.stage}>
              <View style={[styles.pair, { gap: GAP }]}>
                <Finalist film={top} side={-1} width={w} height={posterH} drag={drag} sel={sel} enter={enter}
                  threshold={threshold} onTap={() => choose(-1)} onInfo={onInfo} />
                <Finalist film={bottom} side={1} width={w} height={posterH} drag={drag} sel={sel} enter={enter}
                  threshold={threshold} onTap={() => choose(1)} onInfo={onInfo} />
              </View>
            </View>
          </GestureDetector>
        ) : null}
      </View>
      <View style={styles.finalFoot}>
        {chosen === null ? (
          <Text style={styles.hintText}>Tap the one you’d rather watch tonight</Text>
        ) : null}
        <Animated.View style={[{ alignSelf: 'stretch', alignItems: 'center' }, foot]} pointerEvents={chosen === null ? 'none' : 'auto'}>
          <LockPill label="Lock It" onPress={lock} disabled={chosen === null} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

function Finalist({ film, side, width, height, drag, sel, enter, threshold, onTap, onInfo }: {
  film: DeckFilm; side: -1 | 1; width: number; height: number;
  drag: SharedValue<number>; sel: SharedValue<number>; enter: SharedValue<number>;
  threshold: number;
  onTap: () => void;
  onInfo: (film: DeckFilm) => void;
}) {
  const tap = useTapGesture({ onActivate: () => { 'worklet'; scheduleOnRN(onTap); } });
  const hold = useLongPressGesture({
    minDuration: 380,
    onActivate: () => { 'worklet'; scheduleOnRN(haptics.tap); scheduleOnRN(onInfo, film); },
  });
  const gesture = useExclusiveGestures(hold, tap);

  const card = useAnimatedStyle(() => {
    const lean = Math.max(-1, Math.min(1, (drag.value * side) / threshold));
    const on = Math.max(0, Math.min(1, sel.value * side));
    const off = Math.max(0, Math.min(1, -sel.value * side));
    const toward = Math.max(0, lean);
    const away = Math.max(0, -lean);
    return {
      opacity: enter.value * (1 - 0.35 * away) * (1 - 0.5 * off),
      transform: [
        { translateX: drag.value * 0.1 + side * (1 - enter.value) * 18 },
        { translateY: off * 10 - on * 6 },
        { scale: (0.94 + 0.06 * enter.value) * (1 + 0.04 * toward - 0.03 * away) * (1 + 0.05 * on - 0.06 * off) },
      ],
    };
  });
  const rim = useAnimatedStyle(() => {
    const lean = Math.max(0, Math.min(1, (drag.value * side) / threshold));
    const on = Math.max(0, Math.min(1, sel.value * side));
    return { opacity: Math.max(lean * 0.8, on) };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width }, card]} accessible accessibilityRole="radio"
        accessibilityLabel={`${film.title}${film.year ? `, ${film.year}` : ''}`} accessibilityHint="Choose this film. Touch and hold for details.">
        <View style={{ width, height }}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rimGlow, rim]} />
          <View style={[styles.poster, { width, height }]}>
            {film.poster ? (
              <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover"
                transition={180} recyclingKey={film.key} />
            ) : <PosterFallback title={film.title} />}
          </View>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rimLine, rim]} />
        </View>
        <Text style={styles.filmTitle} numberOfLines={2}>{film.title}</Text>
        <Text style={styles.filmMeta} numberOfLines={1}>{[film.year, film.wildcard ? 'Wildcard' : null].filter(Boolean).join(' · ')}</Text>
      </Animated.View>
    </GestureDetector>
  );
}

// ---------------------------------------------------------------------------
// Round title card
// ---------------------------------------------------------------------------

function RoundCard({ title, detail, onDone }: { title: string; detail: string; onDone: () => void }) {
  const v = useSharedValue(0);
  const reduced = useReducedMotion();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const out = () => {
    if (timer.current) clearTimeout(timer.current);
    v.set(withTiming(0, { duration: 320, easing: easeOut }, (f) => { if (f) scheduleOnRN(onDone); }));
  };
  useEffect(() => {
    haptics.commit();
    v.set(withTiming(1, { duration: reduced ? 200 : 420, easing: easeOut }));
    timer.current = setTimeout(out, 1400);
    return () => { if (timer.current) clearTimeout(timer.current); };
    // Runs once per card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tap = useTapGesture({ onActivate: () => { 'worklet'; scheduleOnRN(out); } });
  const scrim = useAnimatedStyle(() => ({ opacity: v.value }));
  const text = useAnimatedStyle(() => ({
    opacity: v.value,
    transform: [{ scale: 0.96 + 0.04 * v.value }],
  }));
  return (
    <GestureDetector gesture={tap}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cardScrim, scrim]} accessibilityLiveRegion="polite">
        <Animated.View style={[styles.cardText, text]}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.cardDetail}>{detail}</Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  top: { height: 74, justifyContent: 'center' },
  titleBox: { alignItems: 'center', gap: 2, paddingHorizontal: 64 },
  round: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: colors.text },
  count: { fontSize: 13, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  undo: { position: 'absolute', right: space.lg, top: 2 },
  pips: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 },
  pip: { width: 18, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.18)' },
  pipDone: { backgroundColor: 'rgba(255,255,255,0.7)' },
  pipNow: { width: 30, backgroundColor: colors.text },
  stage: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  pair: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center' },
  poster: { borderRadius: radius.poster, overflow: 'hidden', backgroundColor: colors.surface },
  rimGlow: {
    borderRadius: radius.poster, backgroundColor: colors.surface,
    shadowColor: colors.warmLight, shadowOpacity: 0.75, shadowRadius: 22, shadowOffset: { width: 0, height: 0 },
  },
  rimLine: { borderRadius: radius.poster, borderWidth: 1.3, borderColor: colors.rim },
  fallback: { alignItems: 'center', justifyContent: 'center', padding: space.md },
  fallbackText: { ...type.headline, textAlign: 'center' },
  filmTitle: { ...type.headline, marginTop: space.md, textAlign: 'center' },
  filmMeta: { ...type.footnote, marginTop: 2, textAlign: 'center' },
  or: { position: 'absolute', alignSelf: 'center', top: '36%' },
  orGlass: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  orText: { fontSize: 15, fontWeight: '600', color: colors.text },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space.xl },
  hintText: { ...type.footnote, color: colors.textTertiary, textAlign: 'center' },
  finalFoot: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingTop: space.sm, minHeight: 96 },
  cardScrim: { backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center' },
  cardText: { alignItems: 'center', gap: space.sm, paddingHorizontal: space.xl },
  cardTitle: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -0.8, color: colors.text, textAlign: 'center' },
  cardDetail: { ...type.body, color: colors.textSecondary, textAlign: 'center' },
});
