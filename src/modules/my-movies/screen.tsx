import { useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius } from '@/constants/theme';
import { useLog } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { useAverageRatings } from './average-ratings';
import { FilterPills, type Filter } from './filter-pills';
import { MyMoviesHeader } from './header';
import { PosterCard } from './poster-card';
import { SearchResults } from './search-results';
import { hasVisibleInfo, useMyMoviesSettings } from './settings';

const SIDE = 12;
const GAP = 8;

export function MyMoviesScreen() {
  const insets = useSafeAreaInsets();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searching = searchOpen && query.trim().length >= 2;

  const toggleSearch = useCallback(() => {
    setSearchOpen((open) => {
      if (open) setQuery('');
      return !open;
    });
  }, []);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <View style={styles.top}>
        <MyMoviesHeader searchOpen={searchOpen} onToggleSearch={toggleSearch} />
        {searchOpen ? (
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search or add a film"
            placeholderTextColor={colors.textSecondary}
            style={styles.search}
            returnKeyType="search"
            clearButtonMode="while-editing"
            autoCorrect={false}
            autoFocus
            accessibilityLabel="Search or add a film"
          />
        ) : null}
      </View>
      {searching ? <SearchResults query={query} /> : <Grid />}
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

function Grid() {
  const { entries } = useLog();
  const settings = useMyMoviesSettings();
  const [filter, setFilter] = useState<Filter>('All');
  const { width } = useWindowDimensions();
  const cell = Math.floor((width - SIDE * 2 - GAP * 2) / 3);

  const films = useMemo(() => entries.filter((e) => matches(e, filter)), [entries, filter]);
  const ids = useMemo(() => films.map((f) => f.imdbID), [films]);
  const averages = useAverageRatings(ids, hasVisibleInfo(settings) && settings.showAverageRating);

  return (
    <FlatList
      data={films}
      keyExtractor={(f) => f.imdbID}
      numColumns={3}
      columnWrapperStyle={styles.column}
      contentContainerStyle={styles.grid}
      contentInsetAdjustmentBehavior="automatic"
      ListHeaderComponent={
        <View style={styles.pills}>
          <FilterPills value={filter} onChange={setFilter} inset={SIDE} />
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>
          {entries.length ? emptyText(filter) : 'Tap the search button to log your first film.'}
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
  top: { paddingHorizontal: SIDE + 2, gap: 14, paddingBottom: 4 },
  search: {
    height: 44, borderRadius: radius.md, backgroundColor: colors.surface, color: colors.text,
    paddingHorizontal: 14, fontSize: 16,
  },
  pills: { marginHorizontal: -SIDE, marginBottom: 16 },
  grid: { paddingHorizontal: SIDE, paddingTop: 14, paddingBottom: 32, gap: GAP + 2 },
  column: { gap: GAP, justifyContent: 'flex-start' },
  empty: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 40, paddingHorizontal: 20 },
});
