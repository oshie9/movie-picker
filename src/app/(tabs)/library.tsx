import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PosterTile } from '@/components/poster-tile';
import { ScreenTitle } from '@/components/screen-title';
import { colors, radius, space } from '@/constants/theme';
import { searchFilms } from '@/lib/api';
import { starString, useLog } from '@/lib/store';
import type { LogEntry, SearchResult } from '@/lib/types';

const FILTERS = ['All', 'Watched', 'Watchlist', 'Favorites'] as const;
type Filter = (typeof FILTERS)[number];

export default function Library() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const searching = query.trim().length >= 2;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.lg }]}>
      <View style={styles.header}>
        <ScreenTitle>My Movies</ScreenTitle>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search or add a film"
          placeholderTextColor={colors.textSecondary}
          style={styles.search}
          returnKeyType="search"
          clearButtonMode="while-editing"
          autoCorrect={false}
          accessibilityLabel="Search or add a film"
        />
      </View>
      {searching ? <SearchResults query={query} /> : <LoggedGrid />}
    </View>
  );
}

function LoggedGrid() {
  const { entries } = useLog();
  const [filter, setFilter] = useState<Filter>('All');
  const { width } = useWindowDimensions();
  const cellWidth = Math.floor((width - space.xl * 2 - 20) / 3);
  const films = useMemo(
    () =>
      entries.filter(
        (e) =>
          filter === 'All' ||
          (filter === 'Watched' && e.status === 'watched') ||
          (filter === 'Watchlist' && e.status === 'watchlist') ||
          (filter === 'Favorites' && e.favorite),
      ),
    [entries, filter],
  );

  return (
    <FlatList
      data={films}
      keyExtractor={(f) => f.imdbID}
      numColumns={3}
      columnWrapperStyle={{ gap: 10 }}
      contentContainerStyle={styles.grid}
      ListHeaderComponent={
        <View style={styles.pills}>
          {FILTERS.map((f) => (
            <Pressable key={f} onPress={() => setFilter(f)}
              style={[styles.pill, f === filter && styles.pillActive]}
              accessibilityRole="button" accessibilityState={{ selected: f === filter }}>
              <Text style={[styles.pillText, f === filter && styles.pillTextActive]}>{f}</Text>
            </Pressable>
          ))}
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>
          {entries.length ? 'Nothing here yet.' : 'Search above to log your first film.'}
        </Text>
      }
      renderItem={({ item }) => (
        <View style={{ width: cellWidth }}>
          <PosterTile imdbID={item.imdbID} title={item.title} poster={item.poster}
            caption={caption(item)} captionColor={item.status === 'watchlist' ? colors.textSecondary : undefined} />
        </View>
      )}
    />
  );
}

function caption(e: LogEntry) {
  if (e.status === 'watchlist') return '+ Watchlist';
  return `${starString(e.rating) || 'Watched'}${e.favorite ? ' ♥' : ''}`;
}

function SearchResults({ query }: { query: string }) {
  const { get } = useLog();
  const [state, setState] = useState<{ query: string; results: SearchResult[]; error: string | null }>(
    { query: '', results: [], error: null },
  );

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const results = await searchFilms(query);
        if (!cancelled) setState({ query, results, error: null });
      } catch (e) {
        if (!cancelled) setState({ query, results: [], error: e instanceof Error ? e.message : 'Search failed' });
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query]);

  const loading = state.query !== query;
  const { results, error } = state;
  if (error && !loading) return <Text style={styles.empty}>{error}</Text>;
  if (loading && !results.length) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />;

  return (
    <FlatList
      data={results}
      keyExtractor={(r) => r.imdbID}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={<Text style={styles.empty}>No films found.</Text>}
      renderItem={({ item }) => {
        const logged = get(item.imdbID);
        return (
          <Link href={{ pathname: '/film/[id]', params: { id: item.imdbID } }} asChild>
            <Pressable style={styles.result}>
              <View style={styles.thumb}>
                {item.poster ? <Image source={item.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.resultTitle} numberOfLines={2}>{item.title}</Text>
                <Text style={styles.resultMeta}>{item.year}</Text>
              </View>
              {logged ? <Text style={styles.resultTag}>{caption(logged)}</Text> : null}
            </Pressable>
          </Link>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: space.xl, gap: 14 },
  search: {
    height: 44, borderRadius: radius.md, backgroundColor: colors.surface, color: colors.text,
    paddingHorizontal: 14, fontSize: 16,
  },
  pills: { flexDirection: 'row', gap: space.sm, marginBottom: 18 },
  pill: { height: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  pillActive: { backgroundColor: colors.text },
  pillText: { fontSize: 13, fontWeight: '600', color: '#D1D1D6' },
  pillTextActive: { color: colors.onAccent },
  grid: { padding: space.xl, paddingTop: 14, gap: space.lg },
  list: { padding: space.xl, paddingTop: space.md, gap: space.md },
  empty: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 40, paddingHorizontal: space.xl },
  result: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  thumb: { width: 48, height: 72, borderRadius: 6, backgroundColor: colors.surface, overflow: 'hidden' },
  resultTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  resultMeta: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  resultTag: { color: colors.accent, fontSize: 12, fontWeight: '600' },
});
