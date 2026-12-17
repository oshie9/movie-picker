import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/design';

import type { FilmList, ListFilm } from './store';

/** TMDB sizes: ask for one close to what's drawn. */
export const sized = (url: string | null, w: number) => (url ? url.replace(/\/w\d+\//, `/${w <= 92 ? 'w185' : w <= 170 ? 'w342' : 'w500'}/`) : null);

/** Space above the card where the stacked cards peek out. */
export const PEEK = 12;

/**
 * A list's cover, drawn as a little stack of cards like an album in Photos: the cover on top and
 * the next films peeking out behind it. Default face = the first four posters as a mosaic.
 */
export const ListCoverArt = memo(function ListCoverArt({ list, width, stacked = true }: { list: FilmList; width: number; stacked?: boolean }) {
  const height = Math.round(width * 1.5);
  const films = list.films;
  const behind = stacked ? films.filter((f) => f.poster).slice(1, 3) : [];
  return (
    <View style={{ width, height: height + (stacked ? PEEK : 0), justifyContent: 'flex-end' }}>
      {behind.map((f, i) => {
        const s = i === 0 ? 0.9 : 0.8;
        const lift = (height * (1 - s)) / 2 + (i === 0 ? 6 : 12);
        return (
          <View key={f.key} style={[styles.card, styles.behind, { width, height, transform: [{ translateY: -lift }, { scale: s }] }]}>
            <Image source={sized(f.poster, width)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${i === 0 ? 0.45 : 0.62})` }]} />
          </View>
        );
      }).reverse()}
      <View style={[styles.card, { width, height }]}>
        <Face list={list} width={width} height={height} />
        <View style={styles.edge} pointerEvents="none" />
      </View>
    </View>
  );
});

function Face({ list, width, height }: { list: FilmList; width: number; height: number }) {
  const { cover, films } = list;
  if (cover.kind !== 'auto') {
    const f = films.find((x) => x.key === cover.key);
    const src = f ? (cover.kind === 'backdrop' ? f.backdrop?.replace(/\/w\d+\//, '/w780/') ?? null : sized(f.poster, width)) : null;
    if (src) return <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" />;
  }
  const posters = films.filter((f) => f.poster);
  if (posters.length >= 4) return <Mosaic films={posters.slice(0, 4)} width={width} />;
  if (posters.length) {
    return <Image source={sized(posters[0].poster, width)} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" />;
  }
  return (
    <LinearGradient colors={['#2B2B30', '#1A1A1D']} style={[StyleSheet.absoluteFill, styles.empty]}>
      {list.emoji ? (
        <Text style={{ fontSize: Math.round(height * 0.22) }}>{list.emoji}</Text>
      ) : (
        <SymbolView name="film.stack" size={Math.round(width * 0.28)} tintColor={colors.textTertiary} />
      )}
    </LinearGradient>
  );
}

function Mosaic({ films, width }: { films: ListFilm[]; width: number }) {
  return (
    <View style={styles.mosaic}>
      {films.map((f) => (
        <Image key={f.key} source={sized(f.poster, width / 2)} style={styles.tile} contentFit="cover" transition={200} cachePolicy="memory-disk" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.poster, overflow: 'hidden', backgroundColor: colors.surface },
  behind: { position: 'absolute', bottom: 0, left: 0 },
  edge: { ...StyleSheet.absoluteFill, borderRadius: radius.poster, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
  empty: { alignItems: 'center', justifyContent: 'center' },
  mosaic: { ...StyleSheet.absoluteFill, flexDirection: 'row', flexWrap: 'wrap' },
  tile: { width: '50%', height: '50%' },
});
