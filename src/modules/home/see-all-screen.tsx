import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button, colors, SkeletonPoster, space, type } from '@/design';
import { openAddToList, useListsEnabled } from '@/modules/lists';

import { doorById, doorFilms } from './catalog';
import { fromFeed, launchParty } from './party-launch';
import { Poster } from './poster';
import { parseCuratedId, useCuratedRow } from './sections/curated-lists/use-curated';
import { PosterMenuProvider, usePosterMenu } from './poster-menu';
import { getFeedRow, rowName, type FeedFilm, type FeedRow } from './use-home-feed';

const COLUMNS = 3;

/** "See All" for a Home row: the full list as a poster grid. */
export function HomeRowScreen() {
  return <PosterMenuProvider><RowGrid /></PosterMenuProvider>;
}

function RowGrid() {
  const menu = usePosterMenu();
  const { row: rowId } = useLocalSearchParams<{ row: string }>();
  const { width } = useWindowDimensions();
  const door = rowId?.startsWith('door:') ? doorById(rowId.slice(5)) : undefined;
  const doorRow = useDoorRow(door?.id);
  const curated = rowId?.startsWith('curated:') ? parseCuratedId(rowId) : null;
  const curatedRow = useCuratedRow(curated ? rowId : undefined);
  const row = door ? doorRow : curated ? curatedRow ?? undefined : getFeedRow(rowId);
  const tile = (width - space.xl * 2 - space.md * (COLUMNS - 1)) / COLUMNS;
  const title = curated ? curated.vibe.title
    : door ? door.heading ?? (door.id.startsWith('decade') ? `Best of the ${door.title}` : `${door.title} ${door.subtitle}`)
    : row ? rowName(row) : '';

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
        }}
      />
      {row ? (
        <FlatList
          style={styles.screen}
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          data={row.films}
          numColumns={COLUMNS}
          columnWrapperStyle={{ gap: space.md }}
          keyExtractor={(f) => String(f.tmdbId)}
          ListHeaderComponent={curated ? <ListActions title={title} films={row.films} /> : undefined}
          renderItem={({ item }) => (
            <Poster tmdbId={item.tmdbId} title={item.title} year={item.year} poster={item.poster} width={tile}
              caption={item.outside ? 'Something different'
                : row.caption !== 'year' && item.reason ? item.reason
                  : row.caption === 'because' && item.because ? `Like ${item.because.title}` : item.year}
              onLongPress={menu ? () => menu.open(item) : undefined} />
          )}
        />
      ) : door || (curated && curatedRow === undefined) ? (
        <View style={[styles.screen, styles.content, styles.grid]}>
          {Array.from({ length: 9 }, (_, i) => <SkeletonPoster key={i} width={tile} />)}
        </View>
      ) : (
        <View style={[styles.screen, styles.center]}>
          <Text style={styles.muted}>This list has expired. Go back to Home to refresh it.</Text>
        </View>
      )}
    </>
  );
}

/** Curated list page buttons: start a party with these films, or save them all to one of your lists. */
function ListActions({ title, films }: { title: string; films: FeedFilm[] }) {
  const listsOn = useListsEnabled();
  return (
    <View style={styles.actions}>
      <Text style={styles.count}>{films.length} films</Text>
      <View style={styles.buttons}>
        <Button title="Start a Party" icon="person.3.fill" variant="primary" flex haptic="press"
          onPress={() => launchParty(title, films.map(fromFeed))} />
        {listsOn ? (
          <Button title="Add to List" icon="text.badge.plus" variant="glass" flex haptic="tap"
            onPress={() => openAddToList(films.map((f) => ({ imdbID: null, tmdbId: f.tmdbId, title: f.title, year: f.year, poster: f.poster, backdrop: f.backdrop, genres: f.genres })))} />
        ) : null}
      </View>
    </View>
  );
}

/** Loads a decade or country door: its best-loved films, cached on device. */
function useDoorRow(id?: string): FeedRow | undefined {
  const [row, setRow] = useState<FeedRow>();
  useEffect(() => {
    const door = id ? doorById(id) : undefined;
    if (!door) return;
    let live = true;
    doorFilms(door, [1, 2, 3]).then((films: FeedFilm[]) => {
      if (live) setRow({ id: `door:${door.id}`, title: door.title, films, caption: 'year' });
    }).catch(() => {});
    return () => { live = false; };
  }, [id]);
  return row?.id === `door:${id}` ? row : undefined;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, gap: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  actions: { gap: space.md, marginBottom: space.sm },
  count: { ...type.footnote },
  buttons: { flexDirection: 'row', gap: 10 },
  muted: { color: colors.textSecondary, fontSize: 15, textAlign: 'center' },
});
