import RNMaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent, type ViewProps } from 'react-native';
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
  /** The one surprise film in a pass-the-phone deck. */
  wildcard?: boolean;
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
  const { width } = useWindowDimensions();
  const [pan] = useState(() => new Animated.ValueXY());
  const [heart] = useState(() => new Animated.Value(0));
  // Gesture bookkeeping, read only inside handlers.
  const gesture = useRef({ lastTap: 0, busy: false });
  const top = films[0];
  const next = films[1];
  const threshold = width * 0.28;

  const fling = (choice: Choice) => {
    const film = top;
    if (!film || gesture.current.busy) return;
    gesture.current.busy = true;
    Haptics.impactAsync(choice === 'no' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    const toValue = { x: (choice === 'no' ? -1 : 1) * width * 1.5, y: 60 };
    Animated.timing(pan, { toValue, duration: 320, easing: Easing.bezier(0.25, 0.1, 0.25, 1), useNativeDriver: true }).start(() => {
      onChoose(film, choice);
      pan.setValue({ x: 0, y: 0 });
      heart.setValue(0);
      gesture.current.busy = false;
    });
  };

  /** Double-tap the poster to love it, like a photo: a heart blooms, then the card goes right. */
  const love = () => {
    if (gesture.current.busy) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Animated.sequence([
      Animated.spring(heart, { toValue: 1, useNativeDriver: true, damping: 9, stiffness: 260 }),
      Animated.delay(260),
    ]).start(() => fling('love'));
  };

  const onCardPress = (e: GestureResponderEvent) => {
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
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (_, g) => pan.setValue({ x: g.dx, y: g.dy * 0.3 }),
    onPanResponderRelease: (_, g) => {
      if (g.dx > threshold || g.vx > 0.8) fling('yes');
      else if (g.dx < -threshold || g.vx < -0.8) fling('no');
      else Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, damping: 18, stiffness: 220, mass: 0.9 }).start();
    },
    onPanResponderTerminate: () =>
      Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, damping: 18, stiffness: 220 }).start(),
  });

  if (!top) return null;

  const rotate = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: ['-12deg', '0deg', '12deg'] });
  const yesOpacity = pan.x.interpolate({ inputRange: [20, threshold], outputRange: [0, 1], extrapolate: 'clamp' });
  const noOpacity = pan.x.interpolate({ inputRange: [-threshold, -20], outputRange: [1, 0], extrapolate: 'clamp' });
  // The next card grows into place as the top one leaves.
  const behindScale = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: [1, 0.94, 1], extrapolate: 'clamp' });
  const behindOpacity = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: [1, 0.6, 1], extrapolate: 'clamp' });
  const rightEdge = pan.x.interpolate({ inputRange: [0, threshold * 1.4], outputRange: [0, 1], extrapolate: 'clamp' });
  const leftEdge = pan.x.interpolate({ inputRange: [-threshold * 1.4, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const heartScale = heart.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });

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
          <Pressable onPress={onCardPress} style={{ flex: 1 }} accessible={false}>
            <Card film={top} showPlot={showPlot} />
          </Pressable>
          <Animated.View pointerEvents="none" style={[styles.badge, styles.badgeLeft, { opacity: yesOpacity }]}>
            <SymbolView name="checkmark.circle.fill" size={54} tintColor={GREEN} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.badge, styles.badgeRight, { opacity: noOpacity }]}>
            <SymbolView name="xmark.circle.fill" size={54} tintColor={RED} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.heart, { opacity: heart, transform: [{ scale: heartScale }] }]}>
            <SymbolView name="heart.fill" size={110} tintColor={PINK} />
          </Animated.View>
        </Animated.View>
        <EdgeBlur side="left" tint={RED} progress={leftEdge} />
        <EdgeBlur side="right" tint={GREEN} progress={rightEdge} />
      </View>
      <View style={styles.buttons}>
        <GlassButton symbol="xmark" color={colors.text} label={`No to ${top.title}`} onPress={() => fling('no')} />
        <GlassButton symbol="heart.fill" color={PINK} label={`Yes to ${top.title}`} onPress={() => fling('yes')} />
      </View>
      {allowLove ? <Text style={styles.tip}>Double-tap a film you’d love to see.</Text> : null}
    </View>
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
 * (green for yes, red for no, amber for love). The blur is masked by a gradient so it has no hard line.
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
        {film.wildcard ? (
          <View style={styles.wildRow}>
            <SymbolView name="sparkles" size={13} tintColor={colors.accent} />
            <Text style={styles.reason}>WILDCARD · A HIDDEN GEM FOR YOU</Text>
          </View>
        ) : film.reason ? <Text style={styles.reason}>{film.reason.toUpperCase()}</Text> : null}
        <Text style={styles.title} numberOfLines={2}>{film.title}</Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {logline ? <Text style={styles.logline} numberOfLines={3}>{logline}</Text> : null}
      </View>
    </View>
  );
}

const GREEN = '#30D158';
const RED = '#FF453A';
/** iOS system pink, the colour of a loved song or a favourite photo. */
const PINK = '#FF375F';

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  stack: { flex: 1 },
  card: { ...StyleSheet.absoluteFill, borderRadius: radius.lg + 8, overflow: 'hidden', backgroundColor: colors.surface },
  edge: { position: 'absolute' },
  edgeLeft: { top: -40, bottom: -40, left: -space.lg, width: 120 },
  edgeRight: { top: -40, bottom: -40, right: -space.lg, width: 120 },
  cardInner: { flex: 1, justifyContent: 'flex-end' },
  cardBody: { padding: space.xl, gap: 6 },
  reason: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.accent },
  title: { fontFamily: fonts.serif, fontSize: 36, lineHeight: 39, color: colors.text },
  meta: { fontSize: 14, color: '#D1D1D6' },
  logline: { fontSize: 15, lineHeight: 21, color: '#E4E4E8', marginTop: 4 },
  badge: { position: 'absolute', top: 22 },
  badgeLeft: { left: 22 },
  badgeRight: { right: 22 },
  heart: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  buttons: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 44, paddingTop: space.xl, paddingBottom: space.sm },
  round: {
    width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)',
  },
  tip: { textAlign: 'center', fontSize: 13, color: colors.textTertiary, paddingBottom: space.sm },
  wildRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
