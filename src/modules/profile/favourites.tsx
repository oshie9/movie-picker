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

/** Centre poster size against the side ones, by how many tiles share the row. Fewer films, bigger feature. */
const CENTRE_SCALE = [1, 1, 1.7, 1.45, 1.3, 1.3];
const MAX_CENTRE = 170;
const OVERLAP = 10;
/** Every tile glides to its new place and size on one calm spring when films come and go. */
const MOVE = LinearTransition.springify().damping(spring.gentle.damping).stiffness(spring.gentle.stiffness).mass(spring.gentle.mass);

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
 * Favourites: one to five films. The crowned film (or your first) sits in the middle, larger; the
 * rest fan out right, left, right, left, and a quiet + tile takes the next place until there are five.
 * Hold a poster to crown it: a spring bloom and a haptic that settle into a still halo.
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
  const gap = k >= 4 ? -OVERLAP : space.md;
  const scale = CENTRE_SCALE[k];
  const avail = width - size.gutter * 2;
  let side = half ? (avail - half * 2 * gap) / (scale + half * 2) : 96;
  if (side * scale > MAX_CENTRE) side = MAX_CENTRE / scale;
  const centre = side * scale;

  const pick = (slot: number) => router.push({ pathname: '/profile/pick', params: { mode: 'favourite', slot: String(slot) } });

  // A spacer keeps the feature centred when one side has a tile more than the other.
  const row: (Tile | 'spacer')[] = [...(left.length < half ? ['spacer' as const] : []), ...left, tiles[0], ...right];

  return (
    <>
      <View style={[styles.row, { height: (k === 1 ? side : centre) * 1.5 + space.lg }]}>
        {row.map((t, i) => {
          const first = i === 0;
          if (t === 'spacer') return <Animated.View key="spacer" layout={MOVE} style={{ width: side }} />;
          const isFeature = t === tiles[0] && t.film != null;
          const w = isFeature ? centre : side;
          const depth = isFeature ? 10 : 5 - Math.abs(row.indexOf(tiles[0]) - i);
          return (
            <Animated.View key={t.key} layout={MOVE}
              entering={ZoomIn.springify().damping(16)} exiting={ZoomOut.duration(220)}
              style={{ zIndex: depth, marginLeft: first ? 0 : gap }}>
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
    // The poster lifts toward you and lands, like a Home Screen icon picked up and set down.
    pop.set(withSequence(withSpring(1.07, spring.bouncy), withSpring(1, spring.weighty)));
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
        <Animated.View entering={ZoomIn.springify().damping(12).stiffness(260)} exiting={ZoomOut.duration(180)} style={styles.star} pointerEvents="none">
          <SymbolView name="star.fill" size={12} weight="bold" tintColor={colors.accent} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** True when this crowning just happened (not a page opening on an already crowned film). */
const fresh = () => Date.now() - crownedAt < 600;

/** Warm light behind the crowned poster: blooms wide and bright, then settles into a calm, still halo. */
function Halo() {
  const reduced = useReducedMotion();
  const bloom = useSharedValue(0);
  useEffect(() => {
    if (reduced || !fresh()) return;
    bloom.set(withSequence(withTiming(1, { duration: 140, easing: easeOut }), withSpring(0, spring.weighty)));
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
    o.set(withSequence(withTiming(0.28, { duration: 110, easing: easeOut }), withTiming(0, { duration: 700, easing: easeOut })));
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
