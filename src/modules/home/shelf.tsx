import { ScrollView, StyleSheet, View } from 'react-native';

import { colors, SectionHeader, space } from '@/design';
import { starString } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { Poster } from './poster';
import { usePosterMenu } from './poster-menu';
import { RowPartyButton } from './row-party-button';
import type { FeedRow } from './use-home-feed';

const POSTER_WIDTH = 124;

/** A horizontal row of recommended films with a "See All" link. */
export function FeedShelf({ row, seeAll = true, onParty }: { row: FeedRow; seeAll?: boolean; onParty?: (row: FeedRow) => void }) {
  const menu = usePosterMenu();
  if (!row.films.length) return null;
  return (
    <View style={styles.shelf}>
      <SectionHeader title={row.title} eyebrow={row.eyebrow}
        accessory={onParty ? <RowPartyButton label={row.title} onPress={() => onParty(row)} /> : undefined}
        seeAll={seeAll && row.films.length > 6 ? { pathname: '/home/[row]', params: { row: row.id } } : undefined} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {row.films.map((f) => (
          <Poster key={f.tmdbId} tmdbId={f.tmdbId} title={f.title} poster={f.poster} width={POSTER_WIDTH}
            caption={f.outside ? 'Something different' : row.caption === 'because' && f.because ? `Like ${f.because.title}` : f.year}
              onLongPress={menu ? () => menu.open(f) : undefined} />
        ))}
      </ScrollView>
    </View>
  );
}

/** A horizontal row of films from your own log (watchlist, recently watched). */
export function LogShelf({ title, films, rated, onParty }: { title: string; films: LogEntry[]; rated?: boolean; onParty?: () => void }) {
  if (!films.length) return null;
  return (
    <View style={styles.shelf}>
      <SectionHeader title={title} seeAll="/library"
        accessory={onParty && films.length >= 2 ? <RowPartyButton label={title} onPress={onParty} /> : undefined} />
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
