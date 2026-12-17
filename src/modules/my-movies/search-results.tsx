import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, PressableScale, size, space, type } from '@/design';
import { starString, useLog } from '@/lib/store';
import type { LogEntry, SearchResult } from '@/lib/types';
import { searchFilms } from '@/modules/search';

import { friendlyError } from './friendly-error';
import { sized } from './poster-card';

/**
 * Forgiving film search results (logic from the Search module). Same plain list layout as before,
 * with the shared design system's type, colours and press spring + haptic. Backs both the Search
 * tab and My Movies search.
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
        if (!cancelled) setState({ query, results: [], error: friendlyError(e, 'Search failed') });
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
      <View style={[styles.rows, loading && styles.stale]}>
        {results.map((item) => {
          const logged = get(item.imdbID);
          return (
            <PressableScale
              key={item.imdbID}
              style={styles.result}
              scale={0.98}
              onPress={() => router.push({ pathname: '/film/[id]', params: { id: item.imdbID } })}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}${item.year ? `, ${item.year}` : ''}`}
            >
              <View style={styles.thumb}>
                {item.poster ? <Image source={sized(item.poster, 56)} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={item.imdbID} /> : null}
              </View>
              <View style={styles.text}>
                <Text style={type.headline} numberOfLines={2}>{item.title}</Text>
                {item.year ? <Text style={type.footnote}>{item.year}</Text> : null}
              </View>
              {logged ? <Text style={[type.caption, styles.tag]}>{tag(logged)}</Text> : null}
            </PressableScale>
          );
        })}
      </View>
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
  if (e.status === 'watchlist') return '+ Watchlist';
  return `${starString(e.rating) || 'Watched'}${e.favorite ? ' ♥' : ''}`;
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: size.gutter, paddingTop: space.md, paddingBottom: space.xl * 2 },
  rows: { gap: space.md },
  result: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1, gap: 2 },
  spinner: { marginTop: 48 },
  stale: { opacity: 0.6 },
  message: { alignItems: 'center', gap: space.sm, marginTop: 48, paddingHorizontal: space.xl },
  center: { textAlign: 'center' },
  thumb: { width: 48, height: 72, borderRadius: 6, backgroundColor: colors.surface, overflow: 'hidden' },
  tag: { color: colors.accent },
});
