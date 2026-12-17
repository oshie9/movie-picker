import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Button, colors, haptics, ListRow, radius, size, Skeleton, SkeletonText, space, type } from '@/design';
import { getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import type { FilmDetails, SearchResult } from '@/lib/types';
import { RatingCard } from '@/modules/film-rating';
import { searchFilms } from '@/modules/search';

import { friendlyError } from './friendly-error';
import { sized } from './poster-card';

type Props = { visible: boolean; onClose: () => void };

/**
 * Quick log: an iOS page sheet over Movies. Search a film, then rate it, mark it watched or put it
 * on the watchlist, all without leaving the page.
 */
export function QuickLog({ visible, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<SearchResult | null>(null);

  const close = () => {
    onClose();
    setQuery('');
    setPicked(null);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={styles.sheet}>
        <View style={styles.bar}>
          {picked ? (
            <Button title="Back" variant="plain" icon="chevron.left" haptic="select" onPress={() => setPicked(null)} style={styles.barButton} />
          ) : (
            <View style={styles.barButton} />
          )}
          <Text style={type.headline}>Log a Film</Text>
          <Button title="Done" variant="plain" haptic="select" onPress={close} style={styles.barButton} />
        </View>
        {picked ? (
          <LogFilm key={picked.imdbID} result={picked} onDone={close} />
        ) : (
          <Search query={query} setQuery={setQuery} onPick={(r) => { haptics.tap(); setPicked(r); }} />
        )}
      </View>
    </Modal>
  );
}

function Search({ query, setQuery, onPick }: { query: string; setQuery: (q: string) => void; onPick: (r: SearchResult) => void }) {
  const { get } = useLog();
  const [state, setState] = useState<{ q: string; results: SearchResult[]; error?: string }>({ q: '', results: [] });
  const q = query.trim();

  useEffect(() => {
    if (q.length < 2) return;
    let cancelled = false;
    const t = setTimeout(() => {
      searchFilms(q)
        .then((results) => { if (!cancelled) setState({ q, results }); })
        .catch((e) => { if (!cancelled) setState({ q, results: [], error: friendlyError(e) }); });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  const loading = q.length >= 2 && state.q !== q;
  const results = q.length >= 2 ? state.results : [];

  return (
    <>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search films"
        placeholderTextColor={colors.textTertiary}
        style={styles.input}
        autoFocus
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel="Search films"
      />
      {loading && !results.length ? (
        <View style={styles.results}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.skeletonRow}>
              <Skeleton width={40} height={60} radius={6} />
              <SkeletonText lines={2} style={styles.flex} />
            </View>
          ))}
        </View>
      ) : null}
      {!loading && q.length >= 2 && state.error ? <Text style={styles.message}>{state.error}</Text> : null}
      {!loading && q.length >= 2 && !state.error && !results.length ? (
        <Text style={styles.message}>No films found. Try fewer words, or just the start of the title.</Text>
      ) : null}
      <FlatList
        data={results}
        keyExtractor={(r) => r.imdbID}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.results}
        renderItem={({ item }) => {
          const logged = get(item.imdbID);
          return (
            <ListRow
              title={item.title}
              subtitle={item.year}
              haptic={null}
              onPress={() => onPick(item)}
              leading={
                <View style={styles.thumb}>
                  {item.poster ? <Image source={sized(item.poster, 40)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
                </View>
              }
              trailing={logged ? <Text style={styles.tag}>{logged.status === 'watchlist' ? 'Watchlist' : 'Logged'}</Text> : undefined}
            />
          );
        }}
      />
    </>
  );
}

function LogFilm({ result, onDone }: { result: SearchResult; onDone: () => void }) {
  const { get, update } = useLog();
  const [film, setFilm] = useState<FilmDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const entry = get(result.imdbID);

  useEffect(() => {
    let cancelled = false;
    getFilm(result.imdbID)
      .then((f) => { if (!cancelled) setFilm(f); })
      .catch((e) => { if (!cancelled) setError(friendlyError(e, 'Could not load this film.')); });
    return () => { cancelled = true; };
  }, [result.imdbID]);

  const poster = film?.poster ?? result.poster;

  return (
    <Animated.ScrollView entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} contentContainerStyle={styles.log} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}>
        <View style={styles.poster}>
          {poster ? <Image source={sized(poster, 140)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : null}
        </View>
        <Text style={[type.title2, styles.center]} numberOfLines={2}>{film?.title ?? result.title}</Text>
        <Text style={[type.subheadline, styles.center]}>
          {[result.year, film?.genres.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}
        </Text>
      </View>

      {error ? <Text style={[type.subheadline, styles.center]}>{error}</Text> : null}
      {!film && !error ? <Skeleton height={120} radius={radius.lg} /> : null}

      {film ? (
        <>
          <RatingCard
            value={entry?.rating ?? null}
            details={entry?.details ?? null}
            onRate={(rating, details) => update(film, { rating, details, status: 'watched' })}
          />
          <View style={styles.actions}>
            <Button
              title={entry?.status === 'watched' ? 'Watched' : 'Mark Watched'}
              icon={entry?.status === 'watched' ? 'checkmark' : 'eye'}
              variant="primary"
              flex
              haptic="success"
              onPress={() => {
                if (entry?.status !== 'watched') update(film, { status: 'watched' });
                onDone();
              }}
            />
            <Button
              title={entry?.status === 'watchlist' ? 'On Watchlist' : 'Watchlist'}
              icon={entry?.status === 'watchlist' ? 'checkmark' : 'plus'}
              variant="secondary"
              flex
              haptic="success"
              onPress={() => {
                if (entry?.status !== 'watchlist') update(film, { status: 'watchlist', rating: null });
                onDone();
              }}
            />
          </View>
        </>
      ) : null}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.sm },
  barButton: { minWidth: 76 },
  input: {
    ...type.body, height: 40, marginHorizontal: size.gutter, marginBottom: space.sm, paddingHorizontal: 12,
    borderRadius: radius.sm, backgroundColor: colors.fill, color: colors.text,
  },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  flex: { flex: 1 },
  message: { ...type.subheadline, textAlign: 'center', marginTop: 24, paddingHorizontal: size.gutter },
  results: { paddingHorizontal: size.gutter, paddingBottom: 40 },
  thumb: { width: 40, height: 60, borderRadius: 6, backgroundColor: colors.surface, overflow: 'hidden' },
  tag: { ...type.caption, color: colors.accent },
  log: { padding: size.gutter, paddingBottom: 48, gap: space.xl },
  hero: { alignItems: 'center', gap: 6 },
  poster: { width: 140, height: 210, borderRadius: radius.poster, backgroundColor: colors.surface, overflow: 'hidden', marginBottom: 10 },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row', gap: space.md },
});
