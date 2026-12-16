import RNMaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewProps } from 'react-native';
import type { ComponentType, ReactElement } from 'react';

import { colors, fonts, radius, space } from '@/constants/theme';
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
  /** Small amber line, e.g. "On your watchlist". */
  reason?: string | null;
  /** Short plot. When missing and an IMDb id is known, the IMDb logline is fetched. */
  overview?: string | null;
  imdbID?: string | null;
  tmdbId?: number | null;
};

export type Choice = 'no' | 'yes' | 'love';

type Props = {
  /** Films still to swipe, top card first. */
  films: DeckFilm[];
  onChoose: (film: DeckFilm, choice: Choice) => void;
  /** Swipe up / star button for "love it". */
  allowLove?: boolean;
  /** Short plot on the card. On by default. */
  showPlot?: boolean;
};

// The package's class typings predate React 19's; it is a normal component at runtime.
const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

const loglines = new Map<string, string | null>();

export function SwipeDeck({ films, onChoose, allowLove, showPlot = true }: Props) {
  const { width, height } = useWindowDimensions();
  const [pan] = useState(() => new Animated.ValueXY());
  const top = films[0];
  const next = films[1];
  const threshold = width * 0.28;
  const upThreshold = 120;

  const fling = (choice: Choice) => {
    const film = top;
    if (!film) return;
    Haptics.impactAsync(
      choice === 'love' ? Haptics.ImpactFeedbackStyle.Heavy
        : choice === 'yes' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
    );
    const toValue = choice === 'love'
      ? { x: 0, y: -height * 1.1 }
      : { x: (choice === 'yes' ? 1 : -1) * width * 1.5, y: 60 };
    Animated.timing(pan, { toValue, duration: 320, easing: Easing.bezier(0.25, 0.1, 0.25, 1), useNativeDriver: true }).start(() => {
      onChoose(film, choice);
      pan.setValue({ x: 0, y: 0 });
    });
  };

  const responder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) || (!!allowLove && g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx)),
    onPanResponderMove: (_, g) => pan.setValue({ x: g.dx, y: allowLove && g.dy < 0 ? g.dy : g.dy * 0.3 }),
    onPanResponderRelease: (_, g) => {
      if (allowLove && (g.dy < -upThreshold || g.vy < -0.9) && Math.abs(g.dy) > Math.abs(g.dx)) fling('love');
      else if (g.dx > threshold || g.vx > 0.8) fling('yes');
      else if (g.dx < -threshold || g.vx < -0.8) fling('no');
      else Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, damping: 18, stiffness: 220, mass: 0.9 }).start();
    },
    onPanResponderTerminate: () =>
      Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, damping: 18, stiffness: 220 }).start(),
  });

  if (!top) return null;

  const rotate = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: ['-14deg', '0deg', '14deg'] });
  const likeOpacity = pan.x.interpolate({ inputRange: [20, threshold], outputRange: [0, 1], extrapolate: 'clamp' });
  const nopeOpacity = pan.x.interpolate({ inputRange: [-threshold, -20], outputRange: [1, 0], extrapolate: 'clamp' });
  const loveOpacity = pan.y.interpolate({ inputRange: [-upThreshold, -20], outputRange: [1, 0], extrapolate: 'clamp' });
  // The next card grows into place as the top one leaves.
  const behindScale = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: [1, 0.94, 1], extrapolate: 'clamp' });
  const behindOpacity = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: [1, 0.6, 1], extrapolate: 'clamp' });
  const rightEdge = pan.x.interpolate({ inputRange: [0, threshold * 1.4], outputRange: [0, 1], extrapolate: 'clamp' });
  const leftEdge = pan.x.interpolate({ inputRange: [-threshold * 1.4, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const topEdge = pan.y.interpolate({ inputRange: [-upThreshold * 1.4, 0], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <View style={styles.wrap}>
      <View style={styles.stack}>
        {next ? (
          <Animated.View style={[styles.card, { opacity: behindOpacity, transform: [{ scale: behindScale }, { translateY: 10 }] }]}>
            <Card key={next.key} film={next} showPlot={showPlot} />
          </Animated.View>
        ) : null}
        <Animated.View
          key={top.key}
          {...responder.panHandlers}
          style={[styles.card, { transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate }] }]}>
          <Card film={top} showPlot={showPlot} />
          <Animated.View style={[styles.stamp, styles.stampLike, { opacity: likeOpacity }]}>
            <Text style={[styles.stampText, { color: GREEN }]}>YES</Text>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.stampNope, { opacity: nopeOpacity }]}>
            <Text style={[styles.stampText, { color: RED }]}>NO</Text>
          </Animated.View>
          {allowLove ? (
            <Animated.View style={[styles.stamp, styles.stampLove, { opacity: loveOpacity }]}>
              <Text style={[styles.stampText, { color: colors.accent }]}>LOVE IT</Text>
            </Animated.View>
          ) : null}
        </Animated.View>
        <EdgeBlur side="left" tint={RED} progress={leftEdge} />
        <EdgeBlur side="right" tint={GREEN} progress={rightEdge} />
        {allowLove ? <EdgeBlur side="top" tint={colors.accent} progress={topEdge} /> : null}
      </View>
      <View style={styles.buttons}>
        <Pressable onPress={() => fling('no')} style={[styles.round, styles.nope]} accessibilityRole="button"
          accessibilityLabel={`No to ${top.title}`}>
          <Text style={[styles.roundText, { color: RED }]}>✕</Text>
        </Pressable>
        {allowLove ? (
          <Pressable onPress={() => fling('love')} style={[styles.round, styles.small]} accessibilityRole="button"
            accessibilityLabel={`Love ${top.title}`}>
            <Text style={[styles.roundText, { color: colors.accent, fontSize: 22 }]}>★</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => fling('yes')} style={[styles.round, styles.like]} accessibilityRole="button"
          accessibilityLabel={`Yes to ${top.title}`}>
          <Text style={[styles.roundText, { color: colors.onAccent }]}>♥</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * A soft blur that fades in at the edge the card is heading for, with a faint tint
 * (green for yes, red for no, amber for love). The blur is masked by a gradient so it has no hard line.
 */
function EdgeBlur({ side, tint, progress }: { side: 'left' | 'right' | 'top'; tint: string; progress: Animated.AnimatedInterpolation<number> }) {
  const horizontal = side !== 'top';
  const start = side === 'left' ? { x: 0, y: 0.5 } : side === 'right' ? { x: 1, y: 0.5 } : { x: 0.5, y: 0 };
  const end = side === 'left' ? { x: 1, y: 0.5 } : side === 'right' ? { x: 0, y: 0.5 } : { x: 0.5, y: 1 };
  const place = side === 'left' ? styles.edgeLeft : side === 'right' ? styles.edgeRight : styles.edgeTop;
  return (
    <Animated.View pointerEvents="none" style={[styles.edge, place, { opacity: progress }]}>
      <MaskedView
        style={StyleSheet.absoluteFill}
        maskElement={<LinearGradient colors={['#000', 'rgba(0,0,0,0.6)', 'transparent']} locations={[0, 0.45, 1]} start={start} end={end} style={StyleSheet.absoluteFill} />}>
        <BlurView intensity={horizontal ? 28 : 24} tint="dark" style={StyleSheet.absoluteFill} />
        <LinearGradient colors={[`${tint}55`, `${tint}00`]} start={start} end={end} style={StyleSheet.absoluteFill} />
      </MaskedView>
    </Animated.View>
  );
}

function Card({ film, showPlot }: { film: DeckFilm; showPlot: boolean }) {
  const cached = film.imdbID ? loglines.get(film.imdbID) : undefined;
  const [fetched, setFetched] = useState<string | null | undefined>(cached);
  const imdbID = film.overview || !showPlot ? null : film.imdbID;

  useEffect(() => {
    if (!imdbID || loglines.has(imdbID)) return;
    let cancelled = false;
    getFilm(imdbID)
      .then((f) => {
        loglines.set(imdbID, f.logline);
        if (!cancelled) setFetched(f.logline);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [imdbID]);

  const logline = showPlot ? film.overview || fetched : null;
  const meta = [film.year, film.genres.slice(0, 2).join(', '), formatRuntime(film.runtimeMinutes ?? null)]
    .filter(Boolean).join(' · ');
  return (
    <View style={styles.cardInner}>
      {film.poster ? <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
      <LinearGradient colors={['rgba(11,11,13,0)', 'rgba(11,11,13,0.8)', 'rgba(11,11,13,0.97)']}
        locations={[0.35, 0.65, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.cardBody}>
        {film.reason ? <Text style={styles.reason}>{film.reason.toUpperCase()}</Text> : null}
        <Text style={styles.title} numberOfLines={2}>{film.title}</Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {logline ? <Text style={styles.logline} numberOfLines={3}>{logline}</Text> : null}
      </View>
    </View>
  );
}

const GREEN = '#30D158';
const RED = '#FF453A';

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  stack: { flex: 1 },
  card: { ...StyleSheet.absoluteFill, borderRadius: radius.lg + 8, overflow: 'hidden', backgroundColor: colors.surface },
  edge: { position: 'absolute' },
  edgeLeft: { top: -40, bottom: -40, left: -space.lg, width: 120 },
  edgeRight: { top: -40, bottom: -40, right: -space.lg, width: 120 },
  edgeTop: { top: -60, left: -space.lg, right: -space.lg, height: 160 },
  cardInner: { flex: 1, justifyContent: 'flex-end' },
  cardBody: { padding: space.xl, gap: 6 },
  reason: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.accent },
  title: { fontFamily: fonts.serif, fontSize: 36, lineHeight: 39, color: colors.text },
  meta: { fontSize: 14, color: '#D1D1D6' },
  logline: { fontSize: 15, lineHeight: 21, color: '#E4E4E8', marginTop: 4 },
  stamp: { position: 'absolute', top: 36, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 3, borderRadius: 8 },
  stampLike: { left: 24, borderColor: GREEN, transform: [{ rotate: '-12deg' }] },
  stampNope: { right: 24, borderColor: RED, transform: [{ rotate: '12deg' }] },
  stampLove: { alignSelf: 'center', top: 80, borderColor: colors.accent },
  stampText: { fontSize: 28, fontWeight: '900', letterSpacing: 2 },
  buttons: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 28, paddingVertical: space.xl },
  round: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  small: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surfaceRaised },
  nope: { backgroundColor: colors.surfaceRaised },
  like: { backgroundColor: colors.accent },
  roundText: { fontSize: 28, fontWeight: '800' },
});
