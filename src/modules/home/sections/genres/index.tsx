import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { colors, imageCache, PressableScale, SectionHeader, shadow, size, space, TILE_PRESS_SCALE, type } from '@/design';

import { shade } from '../art-tint';
import { useGenreCovers } from './use-genre-covers';

/**
 * The genre tiles. `id` is TMDB's genre id, `color` the light that falls across the card, `line` the
 * small word under the name, `minVotes` how well known its cover film must be.
 */
export const GENRE_TILES = [
  { id: 28, name: 'Action', color: '#E8590C', line: 'Pure adrenaline', minVotes: 3000 },
  { id: 35, name: 'Comedy', color: '#E0A10B', line: 'Big laughs', minVotes: 2000 },
  { id: 18, name: 'Drama', color: '#7048E8', line: 'Stories that stay', minVotes: 3000 },
  { id: 878, name: 'Sci-Fi', color: '#15AABF', line: 'Other worlds', minVotes: 3000 },
  { id: 27, name: 'Horror', color: '#C92A2A', line: 'Lights off', minVotes: 1500 },
  { id: 53, name: 'Thriller', color: '#4C6EF5', line: 'Edge of your seat', minVotes: 3000 },
  { id: 10749, name: 'Romance', color: '#E64980', line: 'Falling for it', minVotes: 1500 },
  { id: 37, name: 'Western', color: '#D9822B', line: 'Dust and grit', minVotes: 500 },
  { id: 16, name: 'Animation', color: '#228BE6', line: 'Drawn to wonder', minVotes: 2000 },
  { id: 80, name: 'Crime', color: '#868E96', line: 'Heists and hits', minVotes: 2000 },
  { id: 14, name: 'Fantasy', color: '#AE3EC9', line: 'Magic and myth', minVotes: 2000 },
  { id: 99, name: 'Documentary', color: '#B08D57', line: 'Real lives', minVotes: 300 },
] as const;

const TILE_H = 132;
const POSTER_W = 78;

/**
 * Browse Genres: a two-column grid of dark cinema cards. Each is lit from one corner in the genre's
 * colour, with its single most popular film's poster tilted in the other corner, casting a shadow,
 * and the name with a small line in SF Pro. No poster appears twice.
 */
export function GenresSection() {
  const { width } = useWindowDimensions();
  const tileW = (width - size.gutter * 2 - space.md) / 2;
  const covers = useGenreCovers(GENRE_TILES);
  return (
    <View style={styles.wrap}>
      <SectionHeader title="Browse Genres" />
      <View style={styles.grid}>
        {GENRE_TILES.map((g) => <GenreTile key={g.id} genre={g} poster={covers[g.id]?.poster ?? null} width={tileW} />)}
      </View>
    </View>
  );
}

function GenreTile({ genre, poster, width }: { genre: (typeof GENRE_TILES)[number]; poster: string | null; width: number }) {
  const router = useRouter();
  const { id, name, color, line } = genre;
  return (
    <PressableScale haptic="tap" scale={TILE_PRESS_SCALE} style={[styles.tile, { width }]}
      onPress={() => router.push({ pathname: '/home/[row]', params: { row: `door:genre-${id}` } })}
      accessibilityRole="button" accessibilityLabel={`${name} films`}>
      {/* Coloured light spilling in from the top-left, falling off into the dark card. */}
      <LinearGradient colors={[`${color}CC`, `${shade(color, 0.55)}66`, 'rgba(11,11,13,0)']} locations={[0, 0.45, 1]}
        start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      {poster ? (
        <Animated.View entering={FadeIn.duration(360)} style={[styles.posterShadow, shadow.card]}>
          <View style={styles.poster}>
            <Image source={poster} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy={imageCache} transition={300} />
            <LinearGradient colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']} locations={[0, 0.35]} style={StyleSheet.absoluteFill} />
          </View>
        </Animated.View>
      ) : null}
      <View style={styles.words}>
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{name}</Text>
        <Text style={styles.line} numberOfLines={1}>{line}</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xxl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingHorizontal: size.gutter },
  tile: {
    height: TILE_H, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  posterShadow: { position: 'absolute', right: -6, bottom: -40, width: POSTER_W, aspectRatio: 2 / 3, transform: [{ rotate: '12deg' }] },
  poster: { flex: 1, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface },
  words: { position: 'absolute', top: 14, left: 14, right: 14 },
  name: { ...type.headline, fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  line: { ...type.caption, fontWeight: '500', color: colors.metaOnArt, marginTop: 2 },
});
