import { Image } from 'expo-image';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, colors, FadeInContent, imageCache, prefetchImages, PressableScale, size, Skeleton, space, type, WatchedMark } from '@/design';
import { starString, useLog } from '@/lib/store';
import type { LogEntry, SearchResult } from '@/lib/types';
import { isOfflineError, peekSearch, searchFilms } from '@/modules/search';

import { sized } from './poster-card';

/**
 * Forgiving film search results (logic from the Search module). Same plain list layout as before,
 * with the shared design system's type, colours and press spring + haptic. Backs both the Search
 * tab and My Movies search.
 */
export function SearchResults({ query }: { query: string }) {
  const { get } = useLog();
  const [state, setState] = useState<SearchState>(() => initial(query));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Already searched this session (e.g. typing back over a title): show it instantly, no wait.
    const cached = peekSearch(query);
    if (cached) {
      setState({ query, results: cached, error: null, offline: false });
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const results = await searchFilms(query);
        if (cancelled) return;
        prefetchImages(results.slice(0, 8).map((r) => (r.poster ? sized(r.poster, 56) : null)));
        setState({ query, results, error: null, offline: false });
      } catch (e) {
        if (cancelled) return;
        setState((prev) => ({
          query,
          // Keep what was on screen, so a dropped signal doesn't blank the list.
          results: prev.results,
          error: e instanceof Error ? e.message : 'Search failed',
          offline: isOfflineError(e),
        }));
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query, attempt]);

  const loading = state.query !== query;
  const { results, error } = state;

  const retry = () => setAttempt((n) => n + 1);

  let body;
  if (error && !loading && !results.length) {
    body = (
      <Message
        title={state.offline ? "You're offline" : "Search isn't working"}
        text={state.offline ? 'Check your connection, then try again.' : error}
        action={<Button title="Try Again" variant="secondary" onPress={retry} />}
      />
    );
  } else if (loading && !results.length) body = <SkeletonRows />;
  else if (!results.length) body = <Message title="No films found" text="Try fewer words, or just the start of the title." />;
  else {
    body = (
      <FadeInContent style={[styles.rows, loading && styles.stale]}>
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
                {item.poster ? <Image source={sized(item.poster, 56)} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy={imageCache} recyclingKey={item.imdbID} /> : null}
                <WatchedMark imdbID={item.imdbID} size={14} />
              </View>
              <View style={styles.text}>
                <Text style={type.headline} numberOfLines={2}>{item.title}</Text>
                {item.year ? <Text style={type.footnote}>{item.year}</Text> : null}
              </View>
              {logged ? <Text style={[type.caption, styles.tag]}>{tag(logged)}</Text> : null}
            </PressableScale>
          );
        })}
      </FadeInContent>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
    >
      {error && !loading && results.length ? (
        <Text style={[type.footnote, styles.banner]} onPress={retry} accessibilityRole="button">
          {state.offline ? "You're offline, showing earlier results. Tap to retry." : 'Couldn\'t refresh. Tap to retry.'}
        </Text>
      ) : null}
      {body}
    </ScrollView>
  );
}

type SearchState = { query: string; results: SearchResult[]; error: string | null; offline: boolean };

function initial(query: string): SearchState {
  const cached = peekSearch(query);
  return cached ? { query, results: cached, error: null, offline: false } : { query: '', results: [], error: null, offline: false };
}

/** Placeholder rows shaped like results (poster, title, year) while the first search loads. */
function SkeletonRows() {
  return (
    <View style={styles.rows} accessibilityLabel="Searching">
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={styles.result}>
          <Skeleton width={48} height={72} radius={6} />
          <View style={styles.text}>
            <Skeleton width={`${70 - (i % 3) * 12}%`} height={17} radius={4} />
            <Skeleton width={40} height={13} radius={4} style={styles.yearLine} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Message({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <View style={styles.message}>
      <Text style={type.headline}>{title}</Text>
      <Text style={[type.subheadline, styles.center]}>{text}</Text>
      {action ? <View style={styles.action}>{action}</View> : null}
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
  yearLine: { marginTop: 6 },
  stale: { opacity: 0.6 },
  message: { alignItems: 'center', gap: space.sm, marginTop: 48, paddingHorizontal: space.xl },
  center: { textAlign: 'center' },
  action: { marginTop: space.md, alignSelf: 'stretch' },
  banner: { textAlign: 'center', marginBottom: space.md },
  thumb: { width: 48, height: 72, borderRadius: 6, backgroundColor: colors.surface, overflow: 'hidden' },
  tag: { color: colors.accent },
});
