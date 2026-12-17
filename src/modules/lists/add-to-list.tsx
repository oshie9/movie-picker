import { SymbolView } from 'expo-symbols';
import { useState, useSyncExternalStore } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { colors, haptics, PressableScale, space, type } from '@/design';

import { ListCoverArt } from './cover';
import { ListEditor } from './editor-sheet';
import { addFilms, toggleFilm, useLists, useListsEnabled, type FilmInput, type FilmList } from './store';

let pending: FilmInput[] | null = null;
const listeners = new Set<() => void>();
const set = (v: FilmInput[] | null) => { pending = v; listeners.forEach((fn) => fn()); };

/**
 * Opens the Add to List sheet for one or more films, from any page (Discover's poster menu,
 * Movies' selection bar, a film page). No-op when Lists is switched off in Settings.
 */
export function openAddToList(films: FilmInput[]) {
  if (films.length) set(films);
}

const keyOf = (f: FilmInput) => f.key ?? f.imdbID ?? `tmdb:${f.tmdbId}`;

/** Mounted once in the root layout. */
export function AddToListHost() {
  const films = useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => pending);
  const enabled = useListsEnabled();
  const close = () => set(null);
  return (
    <Modal visible={enabled && !!films} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      {films ? <Sheet films={films} close={close} /> : null}
    </Modal>
  );
}

function Sheet({ films, close }: { films: FilmInput[]; close: () => void }) {
  const lists = useLists();
  const [creating, setCreating] = useState(false);
  const single = films.length === 1;
  const keys = films.map(keyOf);
  const contains = (l: FilmList) => keys.every((k) => l.films.some((f) => f.key === k));

  const pick = (l: FilmList) => {
    if (single) {
      const added = toggleFilm(l.id, films[0]);
      if (added) haptics.success(); else haptics.select();
      return;
    }
    addFilms(l.id, films);
    haptics.success();
    setTimeout(close, 280);
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.bar}>
        <View style={styles.side} />
        <Text style={type.headline} numberOfLines={1}>{single ? 'Add to List' : `Add ${films.length} Films`}</Text>
        <Pressable onPress={close} hitSlop={12} style={styles.side} accessibilityRole="button"><Text style={styles.done}>Done</Text></Pressable>
      </View>
      {single ? <Text style={styles.sub} numberOfLines={1}>{films[0].title}</Text> : null}
      <FlatList
        data={lists}
        keyExtractor={(l) => l.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <PressableScale onPress={() => setCreating(true)} scale={0.98} style={styles.row} accessibilityRole="button">
            <View style={styles.newIcon}><SymbolView name="plus" size={20} weight="semibold" tintColor={colors.onPrimary} /></View>
            <Text style={[type.body, styles.grow]}>New List…</Text>
          </PressableScale>
        }
        renderItem={({ item }) => {
          const on = contains(item);
          return (
            <PressableScale haptic={null} onPress={() => pick(item)} scale={0.98} style={styles.row} accessibilityRole="button" accessibilityState={{ checked: on }}>
              <ListCoverArt list={item} width={44} stacked={false} />
              <View style={styles.grow}>
                <Text style={type.body} numberOfLines={1}>{item.emoji ? `${item.emoji} ` : ''}{item.name}</Text>
                <Text style={type.footnote}>{item.films.length} {item.films.length === 1 ? 'film' : 'films'}</Text>
              </View>
              {on ? (
                <Animated.View entering={ZoomIn.springify().damping(14).stiffness(300)}>
                  <SymbolView name="checkmark.circle.fill" size={24} tintColor={colors.accent} />
                </Animated.View>
              ) : (
                <SymbolView name="circle" size={24} tintColor={colors.textTertiary} />
              )}
            </PressableScale>
          );
        }}
      />
      <ListEditor visible={creating} films={films} onClose={(id) => { setCreating(false); if (id) setTimeout(close, 300); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl },
  side: { width: 60, alignItems: 'flex-end' },
  done: { ...type.headline, color: colors.accent },
  sub: { ...type.footnote, textAlign: 'center', marginTop: -10, marginBottom: 8, paddingHorizontal: 40 },
  content: { paddingHorizontal: space.lg, paddingBottom: 40 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 8 },
  grow: { flex: 1, gap: 2 },
  newIcon: { width: 44, height: 66, borderRadius: 8, backgroundColor: colors.primaryFill, alignItems: 'center', justifyContent: 'center' },
});
