import RNMaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ComponentType, type ReactElement } from 'react';
import {
  Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
  type LayoutChangeEvent, type ViewProps,
} from 'react-native';
import {
  GestureDetector, GestureHandlerRootView, useCompetingGestures, useExclusiveGestures, usePanGesture, useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  Easing, interpolate, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { colors, fonts, space } from '@/constants/theme';
import { formatRuntime, getFilm } from '@/lib/api';

/** A film on a swipe card. Online parties and pass-the-phone parties both map their films to this. */
export type DeckFilm = {
  key: string;
  title: string;
  year: string | null;
  poster: string | null;
  backdrop?: string | null;
  genres: string[];
  runtimeMinutes?: number | null;
  /** Small line above the title, e.g. "On your watchlist". */
  reason?: string | null;
  /** Short plot. When missing and an IMDb id is known, the IMDb logline is fetched. */
  overview?: string | null;
  imdbID?: string | null;
  tmdbId?: number | null;
  /** The one surprise film in a pass-the-phone deck. */
  wildcard?: boolean;
};

export type Choice = 'no' | 'yes' | 'love';

type Props = {
  /** Films still to swipe, top card first. */
  films: DeckFilm[];
  onChoose: (film: DeckFilm, choice: Choice) => void;
  /** Double-tap the card for "love it". */
  allowLove?: boolean;
  /** Kept for older callers; the plot now lives behind a tap on the card. */
  showPlot?: boolean;
};

// The package's class typings predate React 19's; it is a normal component at runtime.
const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

const GREEN = '#30D158';
const RED = '#FF453A';
/** iOS system pink, the colour of a loved song or a favourite photo. */
const PINK = '#FF375F';
/** Warm projector light around the active card. */
const WARM = '#FFC978';
const INFO_H = 76;
/** How many cards are on screen: the active one, two fanned out behind it, and two waiting. */
const LAYERS = 5;

/**
 * Where each card in the stack rests. 0 is the active card; 1 and 2 fan out to the left and right
 * behind it; 3 and 4 wait, hidden, right behind. x is a fraction of the card's width.
 */
const SLOTS = [
  { x: 0, rot: 0, scale: 1, opacity: 1, dim: 0 },
  { x: -0.25, rot: -8, scale: 0.82, opacity: 1, dim: 0.5 },
  { x: 0.25, rot: 8, scale: 0.82, opacity: 1, dim: 0.5 },
  { x: 0, rot: 0, scale: 0.76, opacity: 0, dim: 0.7 },
  { x: 0, rot: 0, scale: 0.76, opacity: 0, dim: 0.7 },
];

const loglines = new Map<string, string | null>();

/** Plot for a film: TMDB overview when we have it, else the IMDb logline (fetched once, then cached). */
function usePlot(film: DeckFilm | undefined) {
  const imdbID = film && !film.overview ? film.imdbID ?? null : null;
  const [fetched, setFetched] = useState<{ id: string; text: string | null } | null>(null);

  useEffect(() => {
    if (!imdbID || loglines.has(imdbID)) return;
    let cancelled = false;
    getFilm(imdbID)
      .then((f) => {
        loglines.set(imdbID, f.logline);
        if (!cancelled) setFetched({ id: imdbID, text: f.logline });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [imdbID]);

  if (!film) return null;
  if (film.overview) return film.overview;
  if (!film.imdbID) return null;
  return loglines.get(film.imdbID) ?? (fetched?.id === film.imdbID ? fetched.text : null);
}

const runtimeText = (minutes: number | null | undefined) => {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
};

const SHORT_GENRE: Record<string, string> = { 'Science Fiction': 'Sci-Fi', Documentary: 'Doc' };

/**
 * The swipe stack. Every touch and every frame of motion runs on the UI thread (Reanimated +
 * Gesture Handler), so it tracks the finger at the screen's full refresh rate.
 *
 * Which card is on top is also tracked on the UI thread (`stack`), so the moment a card leaves,
 * the next one is already the active card, before React has even re-rendered. No flicker, no wait.
 */
export function SwipeDeck({ films, onChoose, allowLove }: Props) {
  const { width: screenW } = useWindowDimensions();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [infoFor, setInfoFor] = useState<DeckFilm | null>(null);
  const plot = usePlot(infoFor ?? undefined);

  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const press = useSharedValue(0);
  const heart = useSharedValue(0);
  const armed = useSharedValue(0);
  const busy = useSharedValue(false);
  const stack = useSharedValue<string[]>(films.map((f) => f.key));

  const keys = films.map((f) => f.key).join('|');
  const topKey = films[0]?.key ?? '';

  // React has caught up with the UI thread (or an undo brought a card back): sync and unlock.
  useEffect(() => {
    stack.set(keys ? keys.split('|') : []);
    busy.set(false);
  }, [keys, topKey, stack, busy]);

  // Load the next few posters before they're needed, so a new card never pops in.
  const upcoming = films.slice(1, LAYERS + 2).map((f) => f.poster).filter((p): p is string => !!p).join('|');
  useEffect(() => {
    if (upcoming) Image.prefetch(upcoming.split('|'));
  }, [upcoming]);

  const byKey = (key: string) => films.find((f) => f.key === key);
  const commit = (key: string, choice: Choice) => {
    const film = byKey(key);
    if (film) onChoose(film, choice);
  };
  const tick = () => Haptics.selectionAsync();
  const decide = (choice: Choice) => {
    if (choice === 'love') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else Haptics.impactAsync(choice === 'no' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
  };
  const openInfo = (key: string) => {
    const film = byKey(key);
    if (film) setInfoFor(film);
  };

  // Poster size: as large as fits, at 2:3, with the title plate under it.
  const cardW = Math.max(0, Math.min(box.width * 0.74, ((box.height - 24 - INFO_H) * 2) / 3));
  const cardH = cardW * 1.5 + INFO_H;
  const threshold = screenW * 0.24;
  const offscreen = screenW * 1.25;

  /** Sends the active card off to one side, then promotes the next card in the same frame. */
  const fling = (choice: Choice, velocityX: number) => {
    'worklet';
    if (busy.value || stack.value.length === 0) return;
    busy.set(true);
    armed.set(0);
    const key = stack.value[0];
    const dir = choice === 'no' ? -1 : 1;
    const speed = Math.min(Math.abs(velocityX), 4000);
    const duration = Math.max(170, 300 - speed / 25);
    scheduleOnRN(decide, choice);
    dragY.set(withTiming(dragY.value + 30, { duration }));
    dragX.set(withTiming(dir * offscreen, { duration, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (!finished) return;
      stack.set(stack.value.slice(1));
      dragX.set(0);
      dragY.set(0);
      heart.set(0);
      scheduleOnRN(commit, key, choice);
    }));
  };

  const love = () => {
    'worklet';
    if (busy.value) return;
    heart.set(withSequence(
      withSpring(1, { damping: 9, stiffness: 260 }),
      withTiming(1, { duration: 200 }, (finished) => { if (finished) fling('love', 0); }),
    ));
  };

  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-24, 24],
    onBegin: () => {
      'worklet';
      if (!busy.value) press.set(withSpring(1, { damping: 20, stiffness: 400 }));
    },
    onUpdate: (e) => {
      'worklet';
      if (busy.value) return;
      dragX.set(e.translationX);
      dragY.set(e.translationY * 0.2);
      const over = Math.abs(e.translationX) > threshold ? 1 : 0;
      if (over !== armed.value) {
        armed.set(over);
        if (over) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (busy.value) return;
      if (e.translationX > threshold || e.velocityX > 900) fling('yes', e.velocityX);
      else if (e.translationX < -threshold || e.velocityX < -900) fling('no', e.velocityX);
      else {
        armed.set(0);
        dragX.set(withSpring(0, { damping: 17, stiffness: 210, mass: 0.9, velocity: e.velocityX }));
        dragY.set(withSpring(0, { damping: 17, stiffness: 210 }));
      }
    },
    onFinalize: () => {
      'worklet';
      press.set(withSpring(0, { damping: 18, stiffness: 300 }));
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    enabled: !!allowLove,
    onActivate: () => {
      'worklet';
      love();
    },
  });
  const singleTap = useTapGesture({
    onActivate: () => {
      'worklet';
      if (!busy.value && stack.value.length) scheduleOnRN(openInfo, stack.value[0]);
    },
  });
  const gesture = useCompetingGestures(pan, useExclusiveGestures(doubleTap, singleTap));

  // Directional light at the screen edges, and the buttons leaning into the swipe.
  const rightEdge = useAnimatedStyle(() => ({ opacity: interpolate(dragX.value, [0, threshold * 1.4], [0, 1], 'clamp') }));
  const leftEdge = useAnimatedStyle(() => ({ opacity: interpolate(dragX.value, [-threshold * 1.4, 0], [1, 0], 'clamp') }));
  const noButton = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(dragX.value, [-threshold, 0], [1.12, 1], 'clamp') }],
  }));
  const yesButton = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(dragX.value, [0, threshold], [1, 1.12], 'clamp') }],
  }));
  const yesGlow = useAnimatedStyle(() => ({ opacity: interpolate(dragX.value, [0, threshold], [0.45, 1], 'clamp') }));

  if (!films.length) return null;
  const layers = films.slice(0, LAYERS).reverse();
  const tapButton = (choice: Choice) => scheduleOnUI(fling, choice, 0);

  return (
    <GestureHandlerRootView style={styles.wrap}>
      <View style={styles.stage} onLayout={(e: LayoutChangeEvent) => setBox(e.nativeEvent.layout)}>
        {cardW > 0 ? (
          <GestureDetector gesture={gesture}>
            <View style={[styles.hit, { width: box.width, height: box.height }]}>
              {layers.map((film) => (
                <Card key={film.key} film={film} width={cardW} height={cardH} screenW={screenW} threshold={threshold}
                  stack={stack} dragX={dragX} dragY={dragY} press={press} heart={heart} />
              ))}
            </View>
          </GestureDetector>
        ) : null}
        <EdgeBlur side="left" tint={RED} style={leftEdge} />
        <EdgeBlur side="right" tint={GREEN} style={rightEdge} />
      </View>

      <View style={styles.buttons}>
        <Animated.View style={noButton}>
          <Pressable onPress={() => tapButton('no')} accessibilityRole="button" accessibilityLabel={`Pass on ${films[0].title}`}
            style={({ pressed }) => [styles.round, styles.noRound, pressed && styles.pressed]}>
            <BlurView intensity={40} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
            <SymbolView name="xmark" size={30} weight="light" tintColor={colors.text} />
          </Pressable>
        </Animated.View>
        <Animated.View style={yesButton}>
          <Animated.View style={[styles.yesGlow, yesGlow]} pointerEvents="none" />
          <Pressable onPress={() => tapButton('yes')} accessibilityRole="button" accessibilityLabel={`Like ${films[0].title}`}
            style={({ pressed }) => [styles.round, styles.yesRound, pressed && styles.pressed]}>
            <SymbolView name="heart" size={30} weight="regular" tintColor="#111" />
          </Pressable>
        </Animated.View>
      </View>
      <View style={styles.hint} accessibilityElementsHidden>
        <SymbolView name="chevron.left" size={12} tintColor={colors.textTertiary} />
        <Text style={styles.hintText}>Swipe to choose</Text>
        <SymbolView name="chevron.right" size={12} tintColor={colors.textTertiary} />
      </View>

      <DetailsSheet film={infoFor} plot={plot} onClose={() => setInfoFor(null)} />
    </GestureHandlerRootView>
  );
}

/** One film in the stack. Its place (active, fanned out, waiting) is worked out on the UI thread. */
function Card({ film, width, height, screenW, threshold, stack, dragX, dragY, press, heart }: {
  film: DeckFilm; width: number; height: number; screenW: number; threshold: number;
  stack: SharedValue<string[]>; dragX: SharedValue<number>; dragY: SharedValue<number>;
  press: SharedValue<number>; heart: SharedValue<number>;
}) {
  const key = film.key;

  const frame = useAnimatedStyle(() => {
    const role = stack.value.indexOf(key);
    if (role < 0) return { opacity: 0, transform: [{ translateX: screenW * 2 }] };
    if (role === 0) {
      const a = Math.min(Math.abs(dragX.value) / screenW, 1);
      return {
        opacity: 1,
        transform: [
          { translateX: dragX.value },
          { translateY: dragY.value },
          { rotate: `${(dragX.value / screenW) * 11}deg` },
          { scale: 1 - press.value * 0.025 - a * 0.03 },
        ],
      };
    }
    // Behind cards move one place forward as the active card leaves.
    const a = Math.min(Math.abs(dragX.value) / (screenW * 0.9), 1);
    const from = SLOTS[Math.min(role, LAYERS - 1)];
    const to = SLOTS[role - 1];
    const mix = (p: number, q: number) => p + (q - p) * a;
    return {
      opacity: mix(from.opacity, to.opacity),
      transform: [
        { translateX: mix(from.x, to.x) * width },
        { translateY: (1 - mix(from.scale, to.scale)) * height * 0.12 },
        { rotate: `${mix(from.rot, to.rot)}deg` },
        { scale: mix(from.scale, to.scale) },
      ],
    };
  });

  const dim = useAnimatedStyle(() => {
    const role = stack.value.indexOf(key);
    if (role <= 0) return { opacity: 0 };
    const a = Math.min(Math.abs(dragX.value) / (screenW * 0.9), 1);
    const from = SLOTS[Math.min(role, LAYERS - 1)].dim;
    return { opacity: from + (SLOTS[role - 1].dim - from) * a };
  });

  // The warm rim belongs to the active card; it hands over to the next card as this one leaves.
  const warm = useAnimatedStyle(() => {
    const role = stack.value.indexOf(key);
    const a = Math.min(Math.abs(dragX.value) / screenW, 1);
    const on = role === 0 ? 1 - a * 0.6 : role === 1 ? a : 0;
    return { opacity: on * 0.9 };
  });
  const green = useAnimatedStyle(() => ({
    opacity: stack.value[0] === key ? interpolate(dragX.value, [0, threshold], [0, 1], 'clamp') : 0,
  }));
  const red = useAnimatedStyle(() => ({
    opacity: stack.value[0] === key ? interpolate(dragX.value, [-threshold, 0], [1, 0], 'clamp') : 0,
  }));
  const yesBadge = useAnimatedStyle(() => ({
    opacity: stack.value[0] === key ? interpolate(dragX.value, [20, threshold], [0, 1], 'clamp') : 0,
  }));
  const noBadge = useAnimatedStyle(() => ({
    opacity: stack.value[0] === key ? interpolate(dragX.value, [-threshold, -20], [1, 0], 'clamp') : 0,
  }));
  const heartStyle = useAnimatedStyle(() => ({
    opacity: stack.value[0] === key ? heart.value : 0,
    transform: [{ scale: 0.3 + heart.value * 0.7 }],
  }));

  const genre = film.genres[0] ? SHORT_GENRE[film.genres[0]] ?? film.genres[0] : null;
  const meta = [film.year, genre, runtimeText(film.runtimeMinutes)].filter(Boolean).join('  ·  ');
  const shape = { width, height, borderRadius: 22 };

  return (
    <Animated.View style={[styles.card, shape, frame]} pointerEvents="none">
      {/* Light around the card: warm at rest, green or red as it heads off. */}
      <Animated.View style={[styles.glow, shape, { shadowColor: WARM }, warm]} />
      <Animated.View style={[styles.glow, shape, { shadowColor: GREEN, shadowRadius: 34 }, green]} />
      <Animated.View style={[styles.glow, shape, { shadowColor: RED, shadowRadius: 34 }, red]} />

      <View style={[styles.face, shape]}>
        <View style={{ width, height: width * 1.5 }}>
          {film.poster ? (
            <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={film.key} transition={0} />
          ) : (
            <View style={styles.noPoster}><Text style={styles.noPosterText}>{film.title}</Text></View>
          )}
          <LinearGradient colors={['rgba(17,17,19,0)', '#111113']} locations={[0.72, 1]} style={StyleSheet.absoluteFill} />
        </View>
        <View style={styles.plate}>
          {film.wildcard ? (
            <View style={styles.wildRow}>
              <SymbolView name="sparkles" size={11} tintColor={colors.accent} />
              <Text style={styles.wild}>WILDCARD</Text>
            </View>
          ) : null}
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {film.title.toUpperCase()}
          </Text>
          {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
        </View>

        <Animated.View style={[styles.badge, styles.badgeLeft, yesBadge]}>
          <SymbolView name="checkmark.circle.fill" size={46} tintColor={GREEN} />
        </Animated.View>
        <Animated.View style={[styles.badge, styles.badgeRight, noBadge]}>
          <SymbolView name="xmark.circle.fill" size={46} tintColor={RED} />
        </Animated.View>
        <Animated.View style={[styles.heart, heartStyle]}>
          <SymbolView name="heart.fill" size={96} tintColor={PINK} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dim]} />
        {/* A fine bright rim, like light catching the edge of glass. */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.rim, warm]} />
      </View>
    </Animated.View>
  );
}

/** The full details as an iOS sheet: backdrop, title, details and plot. Opens with a tap on the card. */
function DetailsSheet({ film, plot, onClose }: { film: DeckFilm | null; plot: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const meta = film
    ? [film.year, film.genres.join(', '), formatRuntime(film.runtimeMinutes ?? null)].filter(Boolean).join(' · ')
    : '';
  return (
    <Modal visible={!!film} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {film ? (
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
            <View style={styles.sheetArt}>
              {film.backdrop || film.poster ? (
                <Image source={film.backdrop ?? film.poster} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : null}
              <LinearGradient colors={['rgba(28,28,30,0)', '#1C1C1E']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
            </View>
            <View style={styles.sheetBody}>
              {film.wildcard ? <Text style={styles.eyebrow}>WILDCARD · A HIDDEN GEM FOR YOU</Text>
                : film.reason ? <Text style={styles.eyebrow}>{film.reason.toUpperCase()}</Text> : null}
              <Text style={styles.sheetTitle}>{film.title}</Text>
              {meta ? <Text style={styles.sheetMeta}>{meta}</Text> : null}
              <Text style={styles.sheetPlot}>{plot ?? 'No summary available.'}</Text>
            </View>
          </ScrollView>
          <Pressable onPress={onClose} style={styles.sheetClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <BlurView intensity={40} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
            <SymbolView name="xmark" size={14} weight="bold" tintColor={colors.text} />
          </Pressable>
        </View>
      ) : null}
    </Modal>
  );
}

/**
 * A soft blur that fades in at the edge the card is heading for, with a faint tint
 * (green for yes, red for no). The blur is masked by a gradient so it has no hard line.
 */
function EdgeBlur({ side, tint, style }: { side: 'left' | 'right'; tint: string; style: ReturnType<typeof useAnimatedStyle> }) {
  const start = side === 'left' ? { x: 0, y: 0.5 } : { x: 1, y: 0.5 };
  const end = side === 'left' ? { x: 1, y: 0.5 } : { x: 0, y: 0.5 };
  return (
    <Animated.View pointerEvents="none" style={[styles.edge, side === 'left' ? styles.edgeLeft : styles.edgeRight, style]}>
      <MaskedView
        style={StyleSheet.absoluteFill}
        maskElement={<LinearGradient colors={['#000', 'rgba(0,0,0,0.6)', 'transparent']} locations={[0, 0.45, 1]} start={start} end={end} style={StyleSheet.absoluteFill} />}>
        <BlurView intensity={28} tint="dark" style={StyleSheet.absoluteFill} />
        <LinearGradient colors={[`${tint}55`, `${tint}00`]} start={start} end={end} style={StyleSheet.absoluteFill} />
      </MaskedView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  stage: { flex: 1 },
  hit: { alignItems: 'center', justifyContent: 'center' },
  card: { position: 'absolute' },
  glow: { position: 'absolute', backgroundColor: '#111113', shadowOpacity: 0.85, shadowRadius: 26, shadowOffset: { width: 0, height: 0 } },
  face: { overflow: 'hidden', backgroundColor: '#111113' },
  rim: { borderRadius: 22, borderWidth: 1.2, borderColor: 'rgba(255,224,178,0.75)' },
  dim: { backgroundColor: '#000', borderRadius: 22 },
  noPoster: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, backgroundColor: colors.surface },
  noPosterText: { fontSize: 24, fontWeight: '700', color: colors.text, textAlign: 'center' },
  plate: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, gap: 5, marginTop: -6 },
  wildRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  wild: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, color: colors.accent },
  title: { fontFamily: fonts.serif, fontSize: 21, letterSpacing: 3.5, color: '#F2EEE8', textAlign: 'center' },
  meta: { fontSize: 13, color: 'rgba(235,235,245,0.6)', letterSpacing: 0.2 },
  badge: { position: 'absolute', top: 16 },
  badgeLeft: { left: 16 },
  badgeRight: { right: 16 },
  heart: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  edge: { position: 'absolute' },
  edgeLeft: { top: -60, bottom: -60, left: -space.lg, width: 120 },
  edgeRight: { top: -60, bottom: -60, right: -space.lg, width: 120 },
  buttons: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 34, paddingTop: 18 },
  round: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  noRound: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' },
  yesRound: { backgroundColor: '#F4EFE6' },
  yesGlow: {
    position: 'absolute', top: 0, left: 0, width: 76, height: 76, borderRadius: 38, backgroundColor: '#F4EFE6',
    shadowColor: WARM, shadowOpacity: 0.9, shadowRadius: 22, shadowOffset: { width: 0, height: 0 },
  },
  pressed: { transform: [{ scale: 0.93 }] },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingTop: 14, paddingBottom: 6 },
  hintText: { fontSize: 15, color: colors.textTertiary },
  eyebrow: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, color: colors.textSecondary },
  sheet: { flex: 1, backgroundColor: '#1C1C1E' },
  sheetArt: { height: 260 },
  sheetBody: { paddingHorizontal: space.xl, gap: 6, marginTop: -24 },
  sheetTitle: { fontSize: 30, lineHeight: 35, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  sheetMeta: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  sheetPlot: { fontSize: 17, lineHeight: 24, color: '#E5E5EA', marginTop: space.md },
  sheetClose: {
    position: 'absolute', top: 14, right: 16, width: 30, height: 30, borderRadius: 15, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
});

