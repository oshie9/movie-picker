import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, space } from '@/constants/theme';
import { searchFilms } from '@/modules/search';
import { starString, useLog } from '@/lib/store';
import type { LogEntry, SearchResult } from '@/lib/types';

/** Forgiving film search (from the Search module) used to find and log films. */
export function SearchResults({ query }: { query: string }) {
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
    }, 250);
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
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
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
              {logged ? <Text style={styles.resultTag}>{tag(logged)}</Text> : null}
            </Pressable>
          </Link>
        );
      }}
    />
  );
}

function tag(e: LogEntry) {
  if (e.status === 'watchlist') return '+ Watchlist';
  return `${starString(e.rating) || 'Watched'}${e.favorite ? ' ♥' : ''}`;
}

const styles = StyleSheet.create({
  list: { padding: space.xl, paddingTop: space.md, gap: space.md },
  empty: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 40, paddingHorizontal: space.xl },
  result: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  thumb: { width: 48, height: 72, borderRadius: 6, backgroundColor: colors.surface, overflow: 'hidden' },
  resultTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  resultMeta: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  resultTag: { color: colors.accent, fontSize: 12, fontWeight: '600' },
});
