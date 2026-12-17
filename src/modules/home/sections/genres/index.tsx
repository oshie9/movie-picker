import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, imageCache, PressableScale, SectionHeader, shadow, size, space, TILE_PRESS_SCALE, type } from '@/design';

import { shade, useCoverFilm } from '../art-tint';

/** One hue per genre, the way Apple colours its categories. `id` is TMDB's genre id. */
export const GENRE_TILES = [
  { id: 28, name: 'Action', color: '#D9480F' },
  { id: 35, name: 'Comedy', color: '#D99A06' },
  { id: 18, name: 'Drama', color: '#6741D9' },
  { id: 878, name: 'Sci-Fi', color: '#0B8A9C' },
  { id: 27, name: 'Horror', color: '#8E1111' },
  { id: 53, name: 'Thriller', color: '#3F4E6B' },
  { id: 10749, name: 'Romance', color: '#D6336C' },
  { id: 37, name: 'Western', color: '#C2780A' },
  { id: 16, name: 'Animation', color: '#1C7ED6' },
  { id: 80, name: 'Crime', color: '#4B5058' },
  { id: 14, name: 'Fantasy', color: '#9C36B5' },
  { id: 99, name: 'Documentary', color: '#8F7350' },
] as const;

const TILE_H = 96;
const hasPoster = (f: { poster: string | null }) => !!f.poster;

/** Browse Genres: a two-column grid of colour tiles, each with a faint poster tucked in the corner. */
export function GenresSection() {
  const { width } = useWindowDimensions();
  const tileW = (width - size.gutter * 2 - space.md) / 2;
  return (
    <View style={styles.wrap}>
      <SectionHeader title="Browse Genres" />
      <View style={styles.grid}>
        {GENRE_TILES.map((g) => <GenreTile key={g.id} id={g.id} name={g.name} color={g.color} width={tileW} />)}
      </View>
    </View>
  );
}

function GenreTile({ id, name, color, width }: { id: number; name: string; color: string; width: number }) {
  const router = useRouter();
  const cover = useCoverFilm({ with_genres: String(id) }, hasPoster);
  return (
    <PressableScale haptic="tap" scale={TILE_PRESS_SCALE} style={[styles.tile, { width }]}
      onPress={() => router.push({ pathname: '/home/[row]', params: { row: `door:genre-${id}` } })}
      accessibilityRole="button" accessibilityLabel={`${name} films`}>
      <LinearGradient colors={[color, shade(color, 0.45)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {cover?.poster ? (
        <View style={[styles.poster, shadow.card]}>
          <Image source={cover.poster} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy={imageCache} transition={300} />
        </View>
      ) : null}
      <LinearGradient colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']} locations={[0, 0.5]} style={StyleSheet.absoluteFill} />
      <Text style={styles.name} numberOfLines={1}>{name}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xxl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingHorizontal: size.gutter },
  tile: { height: TILE_H, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surface, justifyContent: 'flex-end', padding: 14 },
  poster: {
    position: 'absolute', right: -10, top: 10, width: 62, aspectRatio: 2 / 3, borderRadius: 7, overflow: 'hidden',
    opacity: 0.6, transform: [{ rotate: '14deg' }],
  },
  name: { ...type.headline, fontSize: 18, fontWeight: '700', color: colors.text },
});
