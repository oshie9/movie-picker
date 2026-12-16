import RNMaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentType, type ReactElement } from 'react';
import {
  Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
  type GestureResponderEvent, type LayoutChangeEvent, type ViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space } from '@/constants/theme';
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
  /** Double-tap the poster for "love it". */
  allowLove?: boolean;
  /** A two-line plot under the title. On by default. The full plot is always one tap away. */
  showPlot?: boolean;
};

// The package's class typings predate React 19's; it is a normal component at runtime.
const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

const GREEN = '#30D158';
const RED = '#FF453A';
/** iOS system pink, the colour of a loved song or a favourite photo. */
const PINK = '#FF375F';
const INFO_HEIGHT = 96;
const PLOT_HEIGHT = 40;

/**
 * Each card keeps its own position value from the moment it appears until it is chosen. That way the
 * next card never inherits the last card's off-screen position, which is what made the deck flicker.
 */
const positions = new Map<string, Animated.ValueXY>();
function positionFor(key: string) {
  let p = positions.get(key);
  if (!p) {
    p = new Animated.ValueXY();
    positions.set(key, p);
  }
  return p;
}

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

export function SwipeDeck({ films, onChoose, allowLove, showPlot = true }: Props) {
  const { width: screenWidth } = useWindowDimensions();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [heart] = useState(() => new Animated.Value(0));
  const [infoOpen, setInfoOpen] = useState(false);
  // Gesture bookkeeping, read only inside handlers.
  const gesture = useRef({ lastTap: 0, busy: false });
  const top = films[0];
  const next = films[1];
  const threshold = screenWidth * 0.26;
  const plot = usePlot(top);

  // Load the next few posters before they're needed, so a new card never pops in.
  const upcoming = films.slice(1, 5).map((f) => f.poster).filter((p): p is string => !!p).join('|');
  useEffect(() => {
    if (upcoming) Image.prefetch(upcoming.split('|'));
  }, [upcoming]);

  const pan = top ? positionFor(top.key) : null;

  const fling = (choice: Choice) => {
    if (!top || !pan || gesture.current.busy) return;
    gesture.current.busy = true;
    const film = top;
    Haptics.impactAsync(choice === 'no' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    Animated.timing(pan, {
      toValue: { x: (choice === 'no' ? -1 : 1) * screenWidth * 1.4, y: 40 },
      duration: 300,
      easing: Easing.bezier(0.3, 0.0, 0.2, 1),
      useNativeDriver: true,
    }).start(() => {
      heart.setValue(0);
      positions.delete(film.key);
      gesture.current.busy = false;
      onChoose(film, choice);
    });
  };

  /** Double-tap the poster to love it, like a photo: a heart blooms, then the card goes right. */
  const love = () => {
    if (gesture.current.busy) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Animated.sequence([
      Animated.spring(heart, { toValue: 1, useNativeDriver: true, damping: 9, stiffness: 260 }),
      Animated.delay(220),
    ]).start(() => fling('love'));
  };

  const onPosterPress = (e: GestureResponderEvent) => {
    if (!allowLove) return;
    const now = e.nativeEvent.timestamp;
    if (now - gesture.current.lastTap < 300) {
      gesture.current.lastTap = 0;
      love();
    } else {
      gesture.current.lastTap = now;
    }
  };

  // The handlers only touch refs when a gesture fires, not during render.
  // eslint-disable-next-line react-hooks/refs
  const responder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !gesture.current.busy && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (_, g) => pan?.setValue({ x: g.dx, y: g.dy * 0.25 }),
    onPanResponderRelease: (_, g) => {
      if (g.dx > threshold || g.vx > 0.8) fling('yes');
      else if (g.dx < -threshold || g.vx < -0.8) fling('no');
      else if (pan) Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, damping: 18, stiffness: 220, mass: 0.9 }).start();
    },
    onPanResponderTerminate: () => {
      if (pan) Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, damping: 18, stiffness: 220 }).start();
    },
  });

  if (!top || !pan) return null;

  // Poster size: as large as fits, at 2:3.
  const plotSpace = showPlot ? PLOT_HEIGHT : 0;
  const maxH = Math.max(0, box.height - INFO_HEIGHT - plotSpace);
  const posterH = Math.min(maxH, (box.width * 3) / 2);
  const posterW = (posterH * 2) / 3;

  const rotate = pan.x.interpolate({ inputRange: [-screenWidth, 0, screenWidth], outputRange: ['-10deg', '0deg', '10deg'] });
  const yesOpacity = pan.x.interpolate({ inputRange: [20, threshold], outputRange: [0, 1], extrapolate: 'clamp' });
  const noOpacity = pan.x.interpolate({ inputRange: [-threshold, -20], outputRange: [1, 0], extrapolate: 'clamp' });
  const behindScale = pan.x.interpolate({ inputRange: [-screenWidth, 0, screenWidth], outputRange: [1, 0.93, 1], extrapolate: 'clamp' });
  const behindOpacity = pan.x.interpolate({ inputRange: [-screenWidth, 0, screenWidth], outputRange: [1, 0.5, 1], extrapolate: 'clamp' });
  const rightEdge = pan.x.interpolate({ inputRange: [0, threshold * 1.4], outputRange: [0, 1], extrapolate: 'clamp' });
  const leftEdge = pan.x.interpolate({ inputRange: [-threshold * 1.4, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const heartScale = heart.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
  // The details under the poster fade as the card leaves, then the next film's details fade in.
  const infoOpacity = pan.x.interpolate({ inputRange: [-threshold, 0, threshold], outputRange: [0.15, 1, 0.15], extrapolate: 'clamp' });

  // Render the top two posters as one keyed list, so the next poster is the same view when it
  // becomes the top one: no remount, no image reload, no flash.
  const layers = [next, top].filter((f): f is DeckFilm => !!f);

  return (
    <View style={styles.wrap}>
      <View style={styles.stage} onLayout={(e: LayoutChangeEvent) => setBox(e.nativeEvent.layout)}>
        {posterH > 0 ? (
          <View style={{ width: posterW, height: posterH }}>
            {layers.map((film) => {
              const isTop = film.key === top.key;
              return (
                <Animated.View
                  key={film.key}
                  {...(isTop ? responder.panHandlers : {})}
                  pointerEvents={isTop ? 'auto' : 'none'}
                  style={[
                    styles.poster,
                    isTop
                      ? { transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate }] }
                      : { opacity: behindOpacity, transform: [{ scale: behindScale }] },
                  ]}>
                  <Pressable onPress={isTop ? onPosterPress : undefined} style={StyleSheet.absoluteFill} accessible={false}>
                    {film.poster ? (
                      <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={film.key} />
                    ) : (
                      <View style={styles.noPoster}><Text style={styles.noPosterText}>{film.title}</Text></View>
                    )}
                  </Pressable>
                  {isTop ? (
                    <>
                      <Animated.View pointerEvents="none" style={[styles.badge, styles.badgeLeft, { opacity: yesOpacity }]}>
                        <SymbolView name="checkmark.circle.fill" size={50} tintColor={GREEN} />
                      </Animated.View>
                      <Animated.View pointerEvents="none" style={[styles.badge, styles.badgeRight, { opacity: noOpacity }]}>
                        <SymbolView name="xmark.circle.fill" size={50} tintColor={RED} />
                      </Animated.View>
                      <Animated.View pointerEvents="none" style={[styles.heart, { opacity: heart, transform: [{ scale: heartScale }] }]}>
                        <SymbolView name="heart.fill" size={100} tintColor={PINK} />
                      </Animated.View>
                    </>
                  ) : null}
                </Animated.View>
              );
            })}
          </View>
        ) : null}

        <Animated.View style={[styles.info, { width: Math.max(posterW, 280), height: INFO_HEIGHT + plotSpace, opacity: infoOpacity }]}>
          <Info key={top.key} film={top} plot={showPlot ? plot : null} onMore={() => setInfoOpen(true)} />
        </Animated.View>

        <EdgeBlur side="left" tint={RED} progress={leftEdge} />
        <EdgeBlur side="right" tint={GREEN} progress={rightEdge} />
      </View>

      <View style={styles.buttons}>
        <GlassButton symbol="xmark" color={colors.text} label={`No to ${top.title}`} onPress={() => fling('no')} />
        <GlassButton symbol="heart.fill" color={PINK} label={`Yes to ${top.title}`} onPress={() => fling('yes')} />
      </View>
      {allowLove ? <Text style={styles.tip}>Double-tap a poster to love it.</Text> : null}

      <DetailsSheet film={infoOpen ? top : null} plot={plot} onClose={() => setInfoOpen(false)} />
    </View>
  );
}

/** Title and details under the poster, Apple TV style. Fades in when a new film arrives. */
function Info({ film, plot, onMore }: { film: DeckFilm; plot: string | null; onMore: () => void }) {
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [fade]);

  const meta = [film.year, film.genres.slice(0, 2).join(', '), runtimeText(film.runtimeMinutes)].filter(Boolean).join(' · ');
  return (
    <Animated.View style={{ opacity: fade, alignItems: 'center' }}>
      {film.wildcard ? (
        <View style={styles.wildRow}>
          <SymbolView name="sparkles" size={12} tintColor={colors.accent} />
          <Text style={[styles.eyebrow, { color: colors.accent }]}>WILDCARD</Text>
        </View>
      ) : film.reason ? (
        <Text style={styles.eyebrow} numberOfLines={1}>{film.reason.toUpperCase()}</Text>
      ) : null}
      <Pressable onPress={onMore} style={styles.titleRow} accessibilityRole="button" accessibilityHint="Shows the plot and details">
        <Text style={styles.title} numberOfLines={1}>{film.title}</Text>
        <SymbolView name="info.circle" size={18} tintColor={colors.textSecondary} />
      </Pressable>
      {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
      {plot ? <Text style={styles.plot} numberOfLines={2}>{plot}</Text> : null}
    </Animated.View>
  );
}

const runtimeText = (minutes: number | null | undefined) => {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} hr${m ? ` ${m} min` : ''}` : `${m} min`;
};

/** The full details as an iOS sheet: backdrop, title, details and plot. */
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
              {film.reason ? <Text style={styles.eyebrow}>{film.wildcard ? 'WILDCARD · A HIDDEN GEM FOR YOU' : film.reason.toUpperCase()}</Text> : null}
              <Text style={styles.sheetTitle}>{film.title}</Text>
              {meta ? <Text style={styles.meta}>{meta}</Text> : null}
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

/** A round frosted-glass button with an SF Symbol, like the controls in Photos and Music. */
function GlassButton({ symbol, color, label, onPress }: { symbol: SFSymbol; color: string; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [styles.round, pressed && { transform: [{ scale: 0.92 }] }]}>
      <BlurView intensity={40} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
      <SymbolView name={symbol} size={28} weight="semibold" tintColor={color} />
    </Pressable>
  );
}

/**
 * A soft blur that fades in at the edge the card is heading for, with a faint tint
 * (green for yes, red for no). The blur is masked by a gradient so it has no hard line.
 */
function EdgeBlur({ side, tint, progress }: { side: 'left' | 'right'; tint: string; progress: Animated.AnimatedInterpolation<number> }) {
  const start = side === 'left' ? { x: 0, y: 0.5 } : { x: 1, y: 0.5 };
  const end = side === 'left' ? { x: 1, y: 0.5 } : { x: 0, y: 0.5 };
  return (
    <Animated.View pointerEvents="none" style={[styles.edge, side === 'left' ? styles.edgeLeft : styles.edgeRight, { opacity: progress }]}>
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
  stage: { flex: 1, alignItems: 'center' },
  poster: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  noPoster: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  noPosterText: { fontSize: 26, fontWeight: '700', color: colors.text, textAlign: 'center' },
  info: { paddingTop: space.md, alignItems: 'center' },
  eyebrow: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, color: colors.textSecondary },
  wildRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3, maxWidth: '100%' },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: colors.text, flexShrink: 1 },
  meta: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  plot: { fontSize: 13, lineHeight: 18, color: colors.textTertiary, textAlign: 'center', marginTop: 6, paddingHorizontal: space.sm },
  edge: { position: 'absolute' },
  edgeLeft: { top: -40, bottom: -40, left: -space.lg, width: 120 },
  edgeRight: { top: -40, bottom: -40, right: -space.lg, width: 120 },
  badge: { position: 'absolute', top: 18 },
  badgeLeft: { left: 18 },
  badgeRight: { right: 18 },
  heart: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  buttons: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 44, paddingTop: space.md, paddingBottom: space.sm },
  round: {
    width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)',
  },
  tip: { textAlign: 'center', fontSize: 13, color: colors.textTertiary, paddingBottom: space.sm },
  sheet: { flex: 1, backgroundColor: '#1C1C1E' },
  sheetArt: { height: 260 },
  sheetBody: { paddingHorizontal: space.xl, gap: 6, marginTop: -24 },
  sheetTitle: { fontSize: 30, lineHeight: 35, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  sheetPlot: { fontSize: 17, lineHeight: 24, color: '#E5E5EA', marginTop: space.md },
  sheetClose: {
    position: 'absolute', top: 14, right: 16, width: 30, height: 30, borderRadius: 15, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
});
