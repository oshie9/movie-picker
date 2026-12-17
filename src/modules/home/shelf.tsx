import { useCallback } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';

import { colors, FadeInContent, SectionHeader, SkeletonShelf, space } from '@/design';
import { starString } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { Poster } from './poster';
import { usePosterMenu } from './poster-menu';
import { RowPartyButton } from './row-party-button';
import type { FeedFilm, FeedRow } from './use-home-feed';

const POSTER_WIDTH = 124;

const keyOf = (f: FeedFilm) => String(f.tmdbId);
/** Horizontal lists render a few posters first and the rest as you swipe, so a page of rows opens fast. */
const LIST_PERF = { initialNumToRender: 4, maxToRenderPerBatch: 4, windowSize: 5, removeClippedSubviews: true } as const;
const getItemLayout = (_: unknown, index: number) => ({ length: POSTER_WIDTH + space.md, offset: (POSTER_WIDTH + space.md) * index, index });

/** A horizontal row of recommended films with a "See All" link. Shows a skeleton while loading. */
export function FeedShelf({ row, seeAll = true, onParty, header = true }: {
  row: FeedRow; seeAll?: boolean; onParty?: (row: FeedRow) => void; header?: boolean;
}) {
  const menu = usePosterMenu();
  const renderItem = useCallback(({ item: f }: { item: FeedFilm }) => (
    <Poster tmdbId={f.tmdbId} title={f.title} year={f.year} poster={f.poster} width={POSTER_WIDTH}
      caption={f.outside ? 'Something different'
        : row.caption === 'reason' && f.reason ? f.reason
          : row.caption === 'because' && f.because ? `Like ${f.because.title}` : f.year}
      onLongPress={menu ? () => menu.open(f) : undefined} />
  ), [menu, row.caption]);
  if (row.pending) return <SkeletonShelf posterWidth={POSTER_WIDTH} />;
  if (!row.films.length) return null;
  return (
    <FadeInContent style={header ? styles.shelf : undefined}>
      {header ? (
        <SectionHeader title={row.title} eyebrow={row.eyebrow}
          accessory={onParty ? <RowPartyButton label={row.title} onPress={() => onParty(row)} /> : undefined}
          seeAll={seeAll && row.films.length > 6 ? { pathname: '/home/[row]', params: { row: row.id } } : undefined} />
      ) : null}
      <FlatList horizontal data={row.films} keyExtractor={keyOf} renderItem={renderItem} getItemLayout={getItemLayout}
        showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} {...LIST_PERF} />
    </FadeInContent>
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
          <Poster key={f.imdbID} imdbID={f.imdbID} title={f.title} year={f.year} poster={f.poster} width={POSTER_WIDTH}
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
