import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, ListGroup, ListRow, radius, size, space, type } from '@/design';
import { starString, useLog } from '@/lib/store';
import type { LogEntry, SearchResult } from '@/lib/types';
import { searchFilms } from '@/modules/search';

/**
 * Forgiving film search results (logic from the Search module), shown as an iOS inset-grouped
 * list from the shared design system. Backs both the Search tab and My Movies search.
 */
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

  let body;
  if (error && !loading) body = <Message title="Search isn't working" text={error} />;
  else if (loading && !results.length) body = <ActivityIndicator style={styles.spinner} color={colors.textSecondary} />;
  else if (!results.length) body = <Message title="No films found" text="Try fewer words, or just the start of the title." />;
  else {
    body = (
      <ListGroup style={loading ? styles.stale : undefined}>
        {results.map((item) => {
          const logged = get(item.imdbID);
          return (
            <ListRow
              key={item.imdbID}
              title={item.title}
              subtitle={item.year || undefined}
              leading={
                <View style={styles.thumb}>
                  {item.poster ? <Image source={item.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
                </View>
              }
              trailing={logged ? <Text style={[type.caption, styles.tag]}>{tag(logged)}</Text> : undefined}
              onPress={() => router.push({ pathname: '/film/[id]', params: { id: item.imdbID } })}
              accessibilityLabel={`${item.title}${item.year ? `, ${item.year}` : ''}`}
            />
          );
        })}
      </ListGroup>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
    >
      {body}
    </ScrollView>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.message}>
      <Text style={type.headline}>{title}</Text>
      <Text style={[type.subheadline, styles.center]}>{text}</Text>
    </View>
  );
}

function tag(e: LogEntry) {
  if (e.status === 'watchlist') return 'Watchlist';
  return `${starString(e.rating) || 'Watched'}${e.favorite ? ' ♥' : ''}`;
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: size.gutter, paddingTop: space.md, paddingBottom: space.xl * 2 },
  spinner: { marginTop: 48 },
  stale: { opacity: 0.6 },
  message: { alignItems: 'center', gap: space.sm, marginTop: 48, paddingHorizontal: space.xl },
  center: { textAlign: 'center' },
  thumb: { width: 40, height: 60, borderRadius: radius.sm, backgroundColor: colors.fill, overflow: 'hidden' },
  tag: { color: colors.accent },
});
