import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming,
  ZoomIn, ZoomOut,
} from 'react-native-reanimated';

import { colors, easeOut, haptics, imageCache, PressableScale, radius, shadow, size, space, spring, TILE_PRESS_SCALE, type } from '@/design';

import { MAX_FAVOURITES, toggleCrown, type PinnedFilm } from './store';

/** Largest poster, used when only one or two films share the row. */
const MAX_POSTER = 130;
/** Every tile glides to its new place and size on one calm, bounce-free spring when films come and go. */
const MOVE = LinearTransition.springify().damping(spring.calm.damping).stiffness(spring.calm.stiffness).mass(spring.calm.mass);
const ARRIVE = ZoomIn.springify().damping(spring.calm.damping).stiffness(spring.calm.stiffness).mass(spring.calm.mass);

/** When the crown last changed by hand, so only a fresh crowning blooms (opening the page just shows the halo). */
let crownedAt = 0;

/** Long-press: crown this film (moving the crown), or clear it if it already wears it. */
function crown(film: PinnedFilm) {
  crownedAt = Date.now();
  if (toggleCrown(film.imdbID)) haptics.thud();
  else haptics.select();
}

type Tile = { key: string; film: PinnedFilm | null; slot: number };

/**
 * Favourites: one to five films, all the same size. The crowned film (or your first) sits in the middle; the
 * rest fan out right, left, right, left, and a quiet + tile takes the next place until there are five.
 * Hold a poster to crown it: the glow ramps up with a haptic and settles into a still halo.
 */
export function Favourites({ films, crowned }: { films: PinnedFilm[]; crowned: string | null }) {
  const router = useRouter();
  const { width } = useWindowDimensions();

  const featured = Math.max(0, films.findIndex((f) => f.imdbID === crowned));
  const others = films.map((film, slot) => ({ key: film.imdbID, film, slot })).filter((t) => t.slot !== featured);
  const tiles: Tile[] = [];
  if (films[featured]) tiles.push({ key: films[featured].imdbID, film: films[featured], slot: featured });
  tiles.push(...others);
  if (films.length < MAX_FAVOURITES) tiles.push({ key: 'add', film: null, slot: films.length });

  // Tile 0 in the middle, then odd ones to the right and even ones to the left.
  const right = tiles.filter((_, i) => i > 0 && i % 2 === 1);
  const left = tiles.filter((_, i) => i > 0 && i % 2 === 0).reverse();
  const half = right.length;
  const k = tiles.length;
  const gap = k >= 4 ? space.sm : space.md;
  // Places across the row (the spacer counts), so the middle one stays centred.
  const places = 1 + half * 2;
  const side = Math.min(MAX_POSTER, (width - size.gutter * 2 - (places - 1) * gap) / places);

  const pick = (slot: number) => router.push({ pathname: '/profile/pick', params: { mode: 'favourite', slot: String(slot) } });

  // A spacer keeps the feature centred when one side has a tile more than the other.
  const row: (Tile | 'spacer')[] = [...(left.length < half ? ['spacer' as const] : []), ...left, tiles[0], ...right];

  return (
    <>
      <View style={[styles.row, { height: side * 1.5 + space.lg }]}>
        {row.map((t, i) => {
          const first = i === 0;
          if (t === 'spacer') return <Animated.View key="spacer" layout={MOVE} style={{ width: side }} />;
          const w = side;
          return (
            <Animated.View key={t.key} layout={MOVE} entering={ARRIVE} exiting={ZoomOut.duration(220)}
              style={{ zIndex: t === tiles[0] ? 2 : 1, marginLeft: first ? 0 : gap }}>
              {t.film ? (
                <Poster film={t.film} width={w} crowned={t.film.imdbID === crowned}
                  onPress={() => router.push(`/film/${t.film!.imdbID}`)}
                  onLongPress={() => crown(t.film!)} />
              ) : (
                <PressableScale scale={TILE_PRESS_SCALE} accessibilityRole="button" accessibilityLabel="Add a favourite film"
                  onPress={() => pick(t.slot)} style={[styles.add, { width: w, height: w * 1.5 }]}>
                  <SymbolView name="plus" size={18} weight="semibold" tintColor={colors.textTertiary} />
                </PressableScale>
              )}
            </Animated.View>
          );
        })}
      </View>
      {films.length === 0 ? (
        <Text style={styles.hint}>Tap + to add up to five films you love.</Text>
      ) : !crowned ? (
        <Animated.Text entering={FadeIn} exiting={FadeOut} style={styles.hint}>Hold a poster to crown your favourite.</Animated.Text>
      ) : null}
    </>
  );
}

function Poster({ film, width, crowned, onPress, onLongPress }: {
  film: PinnedFilm; width: number; crowned: boolean; onPress: () => void; onLongPress: () => void;
}) {
  const reduced = useReducedMotion();
  const pop = useSharedValue(1);
  useEffect(() => {
    if (!crowned || reduced || !fresh()) return;
    // The poster lifts slightly toward you on a smooth ramp and eases back down. No bounce.
    pop.set(withSequence(withTiming(1.04, { duration: 220, easing: easeOut }), withSpring(1, spring.calm)));
  }, [crowned, reduced, pop]);
  const lift = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));

  const h = width * 1.5;
  return (
    <Animated.View style={lift}>
      {crowned ? <Halo /> : null}
      <PressableScale scale={TILE_PRESS_SCALE} delayLongPress={380}
        accessibilityRole="button"
        accessibilityLabel={crowned ? `${film.title}, crowned favourite` : film.title}
        accessibilityHint={crowned ? 'Hold to remove the crown' : 'Hold to crown it your favourite'}
        onPress={onPress} onLongPress={onLongPress}
        style={[{ width, height: h, borderRadius: radius.poster }, crowned ? null : shadow.card]}>
        <View style={[styles.poster, crowned ? styles.lit : styles.side]}>
          {film.poster ? (
            <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          ) : (
            <Text style={styles.fallback} numberOfLines={4}>{film.title}</Text>
          )}
          {crowned ? <Flash /> : null}
        </View>
      </PressableScale>
      {crowned ? (
        <Animated.View entering={ARRIVE} exiting={ZoomOut.duration(180)} style={styles.star} pointerEvents="none">
          <SymbolView name="star.fill" size={12} weight="bold" tintColor={colors.accent} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** True when this crowning just happened (not a page opening on an already crowned film). */
const fresh = () => Date.now() - crownedAt < 600;

/** Warm light behind the crowned poster: ramps up wide and bright, then eases into a calm, still halo. */
function Halo() {
  const reduced = useReducedMotion();
  const bloom = useSharedValue(0);
  useEffect(() => {
    if (reduced || !fresh()) return;
    bloom.set(withSequence(withTiming(1, { duration: 260, easing: easeOut }), withSpring(0, spring.calm)));
  }, [reduced, bloom]);
  const glow = useAnimatedStyle(() => ({
    shadowOpacity: 0.7 + 0.3 * bloom.get(),
    shadowRadius: 22 + 30 * bloom.get(),
    transform: [{ scale: 1 + 0.08 * bloom.get() }],
  }));
  return <Animated.View entering={FadeIn.duration(fresh() ? 90 : 300)} exiting={FadeOut.duration(450)} pointerEvents="none" style={[styles.halo, glow]} />;
}

/** A quick wash of light across the artwork as the crown lands. Gone once it settles. */
function Flash() {
  const reduced = useReducedMotion();
  const o = useSharedValue(0);
  useEffect(() => {
    if (reduced || !fresh()) return;
    o.set(withSequence(withTiming(0.24, { duration: 200, easing: easeOut }), withTiming(0, { duration: 700, easing: easeOut })));
  }, [reduced, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, style]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingHorizontal: size.gutter },
  poster: {
    ...StyleSheet.absoluteFill, borderRadius: radius.poster, backgroundColor: colors.surfaceRaised, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  side: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  lit: { borderWidth: 1.3, borderColor: colors.rim },
  halo: {
    ...StyleSheet.absoluteFill, borderRadius: radius.poster, backgroundColor: colors.surfaceRaised,
    shadowColor: colors.warmLight, shadowOffset: { width: 0, height: 0 },
  },
  flash: { backgroundColor: colors.warmLight },
  star: {
    position: 'absolute', top: -9, alignSelf: 'center', width: 24, height: 24, borderRadius: 12,
    backgroundColor: colors.backgroundDeep, borderWidth: 1, borderColor: colors.rim,
    alignItems: 'center', justifyContent: 'center',
  },
  add: {
    borderRadius: radius.poster, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
    backgroundColor: colors.fill, opacity: 0.6, alignItems: 'center', justifyContent: 'center',
  },
  fallback: { ...type.caption, color: colors.text, textAlign: 'center', padding: space.xs },
  hint: { ...type.footnote, textAlign: 'center', marginTop: space.sm, paddingHorizontal: size.gutter },
});
