import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, useAnimatedRef, useScrollOffset, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientGlow, Button, colors, haptics, space, type } from '@/design';
import { useLog } from '@/lib/store';
import { startPartyWithFilms, type DeckFilm } from '@/modules/party';

import { AddFilmsSheet } from './add-films-sheet';
import { ListCoverArt } from './cover';
import { ListEditor } from './editor-sheet';
import { ListsErrorBoundary } from './error-boundary';
import { ReorderList } from './reorder-list';
import { deleteList, removeFilm, reorderFilms, updateList, useList, type ListFilm } from './store';

/** One list: stacked cover, name, Start a Party, Add Films, and the films to drag into order. */
/** A list's page, wrapped so an error shows a message instead of a blank page. */
export function ListScreen() {
  return (
    <ListsErrorBoundary>
      <ListPage />
    </ListsErrorBoundary>
  );
}

function ListPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const list = useList(id);
  const { get } = useLog();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const contentHeight = useSharedValue(0);
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [sheet, setSheet] = useState<'edit' | 'add' | null>(null);

  const entryFor = useCallback((f: ListFilm) => (f.imdbID ? get(f.imdbID) : undefined), [get]);
  const open = useCallback((f: ListFilm) => {
    haptics.tap();
    if (f.imdbID) router.push({ pathname: '/film/[id]', params: { id: f.imdbID } });
  }, []);
  const remove = useCallback((f: ListFilm) => { if (id) removeFilm(id, f.key); }, [id]);
  const reorder = useCallback((keys: string[]) => { if (id) reorderFilms(id, keys); }, [id]);

  const films = useMemo(() => list?.films ?? [], [list]);
  const stats = useMemo(() => {
    let seen = 0;
    let minutes = 0;
    for (const f of films) {
      const e = f.imdbID ? get(f.imdbID) : undefined;
      if (e?.status === 'watched') seen++;
      minutes += e?.runtimeMinutes ?? 0;
    }
    return { seen, minutes };
  }, [films, get]);

  if (!list) {
    return (
      <View style={styles.missing}>
        <Stack.Screen options={{ headerTitle: '' }} />
        <Text style={type.subheadline}>This list was deleted.</Text>
      </View>
    );
  }

  const startParty = () => {
    const deck: DeckFilm[] = films.map((f) => ({
      key: f.imdbID ? `imdb:${f.imdbID}` : f.key, title: f.title, year: f.year || null, poster: f.poster, backdrop: f.backdrop,
      genres: f.genres, imdbID: f.imdbID, tmdbId: f.tmdbId ?? null,
      reason: entryFor(f)?.status === 'watchlist' ? 'On your watchlist' : null,
    }));
    startPartyWithFilms(deck, list.name);
  };

  const more = () => {
    haptics.tap();
    const options = ['Edit Details', 'Remove Films', list.ranked ? 'Turn Off Ranking' : 'Rank This List', 'Delete List', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { options, destructiveButtonIndex: 3, cancelButtonIndex: 4, userInterfaceStyle: 'dark', tintColor: colors.text },
      (i) => {
        if (i === 0) setSheet('edit');
        else if (i === 1) { haptics.select(); setEditing(true); }
        else if (i === 2) { haptics.select(); updateList(list.id, { ranked: !list.ranked }); }
        else if (i === 3) {
          Alert.alert(`Delete “${list.name}”?`, 'The films stay in your Movies. Only the list is removed.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete List', style: 'destructive', onPress: () => { haptics.warning(); router.back(); setTimeout(() => deleteList(list.id), 350); } },
          ]);
        }
      },
    );
  };

  const n = films.length;
  const meta = [
    `${n} ${n === 1 ? 'film' : 'films'}`,
    n ? (stats.seen === n ? 'all watched' : `${n - stats.seen} unseen`) : null,
    stats.minutes >= 60 ? `${Math.round(stats.minutes / 60)} h` : null,
  ].filter(Boolean).join(' · ');
  const glow = films.find((f) => f.backdrop)?.backdrop ?? films[0]?.poster ?? null;

  return (
    <GestureHandlerRootView style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () =>
            editing ? (
              <Pressable onPress={() => { haptics.select(); setEditing(false); }} hitSlop={10} accessibilityRole="button">
                <Text style={styles.done}>Done</Text>
              </Pressable>
            ) : (
              <Pressable onPress={more} hitSlop={12} style={styles.more} accessibilityRole="button" accessibilityLabel="More">
                <SymbolView name="ellipsis" size={18} weight="semibold" tintColor={colors.text} />
              </Pressable>
            ),
        }}
      />
      <View style={[styles.glow, { height: height * 0.62 }]} pointerEvents="none">
        <AmbientGlow image={glow} strength={0.55} />
      </View>
      <Animated.ScrollView
        ref={scrollRef}
        scrollEnabled={!dragging}
        onContentSizeChange={(_, h) => contentHeight.set(h)}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: insets.top + 52, paddingBottom: insets.bottom + 40 }}
      >
        <Animated.View entering={FadeIn.duration(260)} style={styles.hero}>
          <ListCoverArt list={list} width={Math.min(width * 0.42, 190)} />
          <Text style={styles.name} numberOfLines={2}>{list.emoji ? `${list.emoji} ` : ''}{list.name}</Text>
          {list.description ? <Text style={styles.description}>{list.description}</Text> : null}
          <Text style={styles.meta}>{meta}{list.ranked ? ' · Ranked' : ''}</Text>
        </Animated.View>

        <View style={styles.actions}>
          <Button title="Start a Party" icon="person.3.fill" variant="primary" flex disabled={n < 2} onPress={startParty} haptic="commit" />
          <Button title="Add Films" icon="plus" variant="secondary" flex onPress={() => setSheet('add')} />
        </View>

        {n ? (
          <View style={styles.list}>
            <ReorderList
              films={films}
              ranked={list.ranked}
              editing={editing}
              entryFor={entryFor}
              onOpen={open}
              onRemove={remove}
              onReorder={reorder}
              onDragChange={setDragging}
              scrollRef={scrollRef}
              scrollY={scrollY}
              contentHeight={contentHeight}
              viewport={{ top: insets.top + 44, bottom: height - insets.bottom }}
            />
            {n > 1 && !editing ? <Text style={styles.tip}>Hold a film to drag it into place.</Text> : null}
          </View>
        ) : (
          <Text style={styles.empty}>No films yet. Add some you love, or ones you still want to see.</Text>
        )}
      </Animated.ScrollView>

      <ListEditor visible={sheet === 'edit'} list={list} onClose={() => setSheet(null)} />
      <AddFilmsSheet listId={list.id} visible={sheet === 'add'} onClose={() => setSheet(null)} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.backgroundDeep },
  glow: { position: 'absolute', top: 0, left: 0, right: 0 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  hero: { alignItems: 'center', paddingHorizontal: space.xl, gap: 6 },
  name: { ...type.title1, textAlign: 'center', marginTop: space.lg },
  description: { ...type.subheadline, color: colors.textOnArt, textAlign: 'center' },
  meta: { ...type.footnote, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.xl, marginTop: space.xl, marginBottom: space.lg },
  list: { paddingHorizontal: space.sm },
  tip: { ...type.footnote, color: colors.textTertiary, textAlign: 'center', marginTop: space.md },
  empty: { ...type.subheadline, textAlign: 'center', paddingHorizontal: 40, marginTop: space.xl },
  done: { ...type.headline, color: colors.accent },
  more: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
