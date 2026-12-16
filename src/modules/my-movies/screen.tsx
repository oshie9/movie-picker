import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { useLog } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { useAverageRatings } from './average-ratings';
import { Backdrop } from './backdrop';
import { FilterPills, type Filter } from './filter-pills';
import { MyMoviesHeader } from './header';
import { PosterCard } from './poster-card';
import { hasVisibleInfo, useMyMoviesSettings } from './settings';
import { sortFilms } from './sort';

const SIDE = 12;
const GAP = 8;

export function MyMoviesScreen() {
  const insets = useSafeAreaInsets();
  const { entries } = useLog();
  const scrollY = useSharedValue(0);
  const glow = entries.find((e) => e.backdrop || e.poster);

  return (
    <View style={styles.screen}>
      <Backdrop image={glow ? glow.backdrop ?? glow.poster : null} scrollY={scrollY} />
      <Grid header={<MyMoviesHeader />} scrollY={scrollY} topInset={insets.top + 12} />
    </View>
  );
}

function matches(e: LogEntry, f: Filter) {
  return (
    f === 'All' ||
    (f === 'Watched' && e.status === 'watched') ||
    (f === 'Watchlist' && e.status === 'watchlist') ||
    (f === 'Favorites' && e.favorite)
  );
}

type GridProps = { header: ReactNode; scrollY: SharedValue<number>; topInset: number };

/** The title scrolls with the grid, so pulling down moves the whole page and stretches the backdrop. */
function Grid({ header, scrollY, topInset }: GridProps) {
  const { entries } = useLog();
  const insets = useSafeAreaInsets();
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  const settings = useMyMoviesSettings();
  const [filter, setFilter] = useState<Filter>('All');
  const { width } = useWindowDimensions();
  const cell = Math.floor((width - SIDE * 2 - GAP * 2) / 3);

  const filtered = useMemo(() => entries.filter((e) => matches(e, filter)), [entries, filter]);
  const ids = useMemo(() => filtered.map((f) => f.imdbID), [filtered]);
  const needAverages = (hasVisibleInfo(settings) && settings.showAverageRating) || settings.sortKey === 'imdbRating';
  const averages = useAverageRatings(ids, needAverages);
  const films = useMemo(
    () => sortFilms(filtered, settings.sortKey, settings.sortDir, (id) => averages[id]?.r),
    [filtered, settings.sortKey, settings.sortDir, averages],
  );

  return (
    <Animated.FlatList
      data={films}
      onScroll={onScroll}
      scrollEventThrottle={16}
      keyExtractor={(f) => f.imdbID}
      numColumns={3}
      columnWrapperStyle={styles.column}
      contentContainerStyle={[styles.grid, { paddingTop: topInset, paddingBottom: insets.bottom + 80 }]}
      contentInsetAdjustmentBehavior="never"
      ListHeaderComponent={
        <View style={styles.pills}>
          {header ? <View style={styles.listHeader}>{header}</View> : null}
          <FilterPills value={filter} onChange={setFilter} inset={SIDE} />
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>
          {entries.length ? emptyText(filter) : 'Tap Search below to find and log your first film.'}
        </Text>
      }
      renderItem={({ item }) => (
        <PosterCard entry={item} averageRating={averages[item.imdbID]?.r} settings={settings} width={cell} />
      )}
    />
  );
}

function emptyText(f: Filter) {
  if (f === 'Watchlist') return 'Your watchlist is empty.';
  if (f === 'Favorites') return 'Tap the heart on a film to add it here.';
  return 'Nothing here yet.';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  listHeader: { paddingHorizontal: SIDE * 2 + 2, marginBottom: 14 },
  pills: { marginHorizontal: -SIDE, marginBottom: 16 },
  grid: { paddingHorizontal: SIDE, gap: GAP + 2 },
  column: { gap: GAP, justifyContent: 'flex-start' },
  empty: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 40, paddingHorizontal: 20 },
});
