import { ScrollView, StyleSheet, View } from 'react-native';

import { colors, SectionHeader, space } from '@/design';
import { starString } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { Poster } from './poster';
import type { FeedRow } from './use-home-feed';

const POSTER_WIDTH = 124;

/** A horizontal row of recommended films with a "See All" link. */
export function FeedShelf({ row, seeAll = true }: { row: FeedRow; seeAll?: boolean }) {
  if (!row.films.length) return null;
  return (
    <View style={styles.shelf}>
      <SectionHeader title={row.title} eyebrow={row.eyebrow}
        seeAll={seeAll && row.films.length > 6 ? { pathname: '/home/[row]', params: { row: row.id } } : undefined} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {row.films.map((f) => (
          <Poster key={f.tmdbId} tmdbId={f.tmdbId} title={f.title} poster={f.poster} width={POSTER_WIDTH}
            caption={row.caption === 'because' && f.because ? `Like ${f.because.title}` : f.year} />
        ))}
      </ScrollView>
    </View>
  );
}

/** A horizontal row of films from your own log (watchlist, recently watched). */
export function LogShelf({ title, films, rated }: { title: string; films: LogEntry[]; rated?: boolean }) {
  if (!films.length) return null;
  return (
    <View style={styles.shelf}>
      <SectionHeader title={title} seeAll="/library" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {films.slice(0, 12).map((f) => (
          <Poster key={f.imdbID} imdbID={f.imdbID} title={f.title} poster={f.poster} width={POSTER_WIDTH}
            caption={rated ? starString(f.rating) || 'Watched' : f.year}
            captionColor={rated && f.rating ? colors.accent : undefined} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: { marginTop: space.xxl },
  row: { gap: space.md, paddingHorizontal: space.xl },
});
