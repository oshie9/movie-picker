import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { colors, haptics, imageCache, PressableScale, radius, shadow, size, space, TILE_PRESS_SCALE, type } from '@/design';

import type { PinnedFilm } from './store';

/** Left to right: #4, #2, #1, #3, #5. Number one sits in the middle, a little larger. */
const ORDER = [3, 1, 0, 2, 4];
const OVERLAP = 10;
const CENTRE_SCALE = 1.3;

/** Your five favourite films, fanned out with #1 in the centre under a warm rim light. */
export function TopFive({ films }: { films: (PinnedFilm | null)[] }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  // Four side posters plus one larger centre poster, overlapping slightly, fill the row.
  const side = Math.min(96, (width - size.gutter * 2 + OVERLAP * 4) / (4 + CENTRE_SCALE));
  const pick = (slot: number) => router.push({ pathname: '/profile/pick', params: { mode: 'favourite', slot: String(slot) } });

  const empty = films.every((f) => !f);
  return (
    <>
    <View style={styles.row}>
      {ORDER.map((slot, i) => {
        const film = films[slot];
        const centre = slot === 0;
        const w = centre ? side * CENTRE_SCALE : side;
        return (
          <Animated.View key={slot} entering={ZoomIn.springify().damping(16).delay(60 * Math.abs(i - 2))}
            style={{ zIndex: 3 - Math.abs(i - 2), marginLeft: i === 0 ? 0 : -OVERLAP, alignItems: 'center' }}>
            <PressableScale scale={TILE_PRESS_SCALE}
              accessibilityRole="button"
              accessibilityLabel={film ? `Number ${slot + 1}, ${film.title}` : `Choose your number ${slot + 1} film`}
              onPress={() => (film ? router.push(`/film/${film.imdbID}`) : pick(slot))}
              onLongPress={() => { haptics.commit(); pick(slot); }}
              style={[{ width: w, height: w * 1.5, borderRadius: radius.poster }, centre ? shadow.rim : shadow.card]}>
              <View style={[styles.poster, centre ? styles.centre : styles.side]}>
              {film?.poster ? (
                <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
              ) : film ? (
                <Text style={styles.fallback} numberOfLines={4}>{film.title}</Text>
              ) : (
                <SymbolView name="plus" size={18} weight="semibold" tintColor={colors.textSecondary} />
              )}
              </View>
            </PressableScale>
            <Text style={[styles.rank, centre && { color: colors.text }]}>{slot + 1}</Text>
          </Animated.View>
        );
      })}
    </View>
    {empty ? <Text style={styles.hint}>Tap + to choose the films you love most. Your #1 sits in the middle.</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingHorizontal: size.gutter },
  poster: {
    ...StyleSheet.absoluteFill, borderRadius: radius.poster, backgroundColor: colors.surfaceRaised, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  side: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  centre: { borderWidth: 1.3, borderColor: colors.rim },
  fallback: { ...type.caption, color: colors.text, textAlign: 'center', padding: space.xs },
  hint: { ...type.footnote, textAlign: 'center', marginTop: space.md, paddingHorizontal: size.gutter },
  rank: { ...type.caption, marginTop: space.sm, fontVariant: ['tabular-nums'] },
});
