import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { colors, haptics, PressableScale, radius, space, type } from '@/design';
import { getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import { searchFilms } from '@/modules/search';

import { sized } from './cover';
import { friendlyError } from './friendly-error';
import { enrichFilm, filmFromLog, toggleFilm, useList, type FilmInput } from './store';

type Props = { listId: string; visible: boolean; onClose: () => void };

/** Add Films: search any film (seen or not), or pick from your own Movies when the field is empty. */
export function AddFilmsSheet({ listId, visible, onClose }: Props) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {visible ? <Sheet listId={listId} onClose={onClose} /> : null}
    </Modal>
  );
}

function Sheet({ listId, onClose }: { listId: string; onClose: () => void }) {
  const list = useList(listId);
  const { entries, get } = useLog();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ q: string; films: FilmInput[]; error?: string } | null>(null);
  const q = query.trim();
  const searching = q.length >= 2;
  const results = searching && found?.q === q ? found.films : searching ? (found?.films ?? []) : null;
  const busy = searching && found?.q !== q;

  useEffect(() => {
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      searchFilms(q)
        .then((r) => r.map((s): FilmInput => {
          const e = get(s.imdbID);
          return e ? filmFromLog(e) : { imdbID: s.imdbID, title: s.title, year: s.year, poster: s.poster, backdrop: null, genres: [] };
        }))
        .then((films) => { if (live) setFound({ q, films }); })
        .catch((e) => { if (live) setFound({ q, films: [], error: friendlyError(e) }); });
    }, 280);
    return () => { live = false; clearTimeout(t); };
  }, [q, get]);

  // Empty field: your watchlist first, then everything you've logged.
  const yours = useMemo(
    () => [...entries.filter((e) => e.status === 'watchlist'), ...entries.filter((e) => e.status !== 'watchlist')].map(filmFromLog),
    [entries],
  );
  const inList = useMemo(() => new Set(list?.films.map((f) => f.key)), [list]);
  const data = results ?? yours;

  const toggle = (f: FilmInput) => {
    const added = toggleFilm(listId, f);
    if (added) {
      haptics.success();
      if (!f.backdrop && f.imdbID) {
        getFilm(f.imdbID).then((d) => enrichFilm(listId, f.imdbID!, { backdrop: d.backdrop, genres: d.genres, poster: d.poster })).catch(() => {});
      }
    } else haptics.select();
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.bar}>
        <View style={styles.side} />
        <Text style={type.headline} numberOfLines={1}>Add Films</Text>
        <Pressable onPress={onClose} hitSlop={12} style={styles.side} accessibilityRole="button"><Text style={styles.done}>Done</Text></Pressable>
      </View>
      <View style={styles.field}>
        <SymbolView name="magnifyingglass" size={16} tintColor={colors.textTertiary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search any film"
          placeholderTextColor={colors.textTertiary}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          selectionColor={colors.accent}
          style={styles.input}
        />
        {busy ? <ActivityIndicator size="small" color={colors.textSecondary} /> : null}
      </View>
      <FlatList
        data={data}
        keyExtractor={(f) => f.imdbID ?? String(f.tmdbId)}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        ListHeaderComponent={<Text style={styles.section}>{results ? 'RESULTS' : 'FROM YOUR MOVIES'}</Text>}
        ListEmptyComponent={<Text style={styles.empty}>{results ? (busy ? ' ' : found?.error ?? 'No films found.') : 'Search for any film above.'}</Text>}
        renderItem={({ item }) => {
          const on = inList.has(item.imdbID ?? `tmdb:${item.tmdbId}`);
          return (
            <PressableScale haptic={null} scale={0.98} onPress={() => toggle(item)} style={styles.row} accessibilityRole="button" accessibilityState={{ checked: on }}>
              <View style={styles.thumb}>{item.poster ? <Image source={sized(item.poster, 44)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
              <View style={styles.text}>
                <Text style={type.body} numberOfLines={1}>{item.title}</Text>
                <Text style={type.footnote}>{item.year}</Text>
              </View>
              {on ? (
                <Animated.View entering={ZoomIn.springify().damping(14).stiffness(300)}>
                  <SymbolView name="checkmark.circle.fill" size={26} tintColor={colors.accent} />
                </Animated.View>
              ) : (
                <SymbolView name="plus.circle" size={26} tintColor={colors.textSecondary} />
              )}
            </PressableScale>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl },
  side: { width: 60, alignItems: 'flex-end' },
  done: { ...type.headline, color: colors.accent },
  field: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: space.lg, paddingHorizontal: 12, height: 40,
    borderRadius: radius.sm, backgroundColor: colors.fill,
  },
  input: { ...type.body, flex: 1, height: 40 },
  content: { paddingHorizontal: space.lg, paddingBottom: 40 },
  section: { ...type.footnote, marginTop: space.lg, marginBottom: 4 },
  empty: { ...type.subheadline, textAlign: 'center', marginTop: 40 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 7 },
  thumb: { width: 40, height: 60, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surface },
  text: { flex: 1, gap: 2 },
});
