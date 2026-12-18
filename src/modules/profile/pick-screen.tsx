import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button, colors, haptics, imageCache, PressableScale, Skeleton, SkeletonPoster, radius, size, space, TILE_PRESS_SCALE, type } from '@/design';
import { getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import { searchFilms } from '@/modules/search';

import { MAX_FAVOURITES, pinFilm, setProfile, useProfile } from './store';

type Item = { imdbID: string; title: string; year: string; poster: string | null; backdrop: string | null };
const GAP = 10;

/**
 * One picker for both jobs: `mode=banner` chooses the Profile banner from any film's backdrop;
 * `mode=favourite&slot=N` adds or changes a favourite. Shows your films first; the search bar finds any film.
 */
export function PickScreen() {
  const params = useLocalSearchParams<{ mode?: string; slot?: string }>();
  const banner = params.mode === 'banner';
  const slot = Math.min(MAX_FAVOURITES - 1, Math.max(0, Number(params.slot ?? 0) || 0));
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { entries } = useLog();
  const profile = useProfile();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ q: string; items: Item[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      searchFilms(q)
        .then((r) => { if (live) setFound({ q, items: r.map((f) => ({ ...f, backdrop: null })) }); })
        .catch(() => { if (live) setFound({ q, items: [] }); });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [query]);
  // Search results replace your films while the search bar holds two or more letters.
  const results = query.trim().length >= 2 && found ? found.items : null;
  const searching = query.trim().length >= 2 && found?.q !== query.trim();

  const mine = useMemo<Item[]>(() => entries
    .filter((e) => (banner ? !!e.backdrop : e.status === 'watched'))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.rating ?? 0) - (a.rating ?? 0)), [entries, banner]);

  // Your films as wide backdrops when choosing a banner; posters everywhere else.
  const wide = banner && !results;
  const cols = wide ? 2 : 3;
  const tileW = (width - size.gutter * 2 - GAP * (cols - 1)) / cols;
  const items = results ?? mine;
  const current = banner ? profile.banner?.imdbID : profile.favourites[slot]?.imdbID;

  const choose = async (item: Item) => {
    if (busy) return;
    setNote(null);
    if (banner) {
      let backdrop = item.backdrop;
      if (!backdrop) {
        setBusy(item.imdbID);
        backdrop = await getFilm(item.imdbID).then((f) => f.backdrop).catch(() => null);
        setBusy(null);
      }
      if (!backdrop) { haptics.warning(); setNote(`No banner art for ${item.title}. Try another film.`); return; }
      setProfile({ banner: { imdbID: item.imdbID, title: item.title, backdrop } });
    } else {
      pinFilm(slot, { imdbID: item.imdbID, title: item.title, poster: item.poster });
    }
    haptics.success();
    router.back();
  };

  const header = (
    <View style={styles.header}>
      {!banner && profile.favourites[slot] ? (
        <Button title={'Remove from Favourites'} variant="secondary" icon="minus.circle" haptic="press"
          onPress={() => { pinFilm(slot, null); router.back(); }} style={{ marginBottom: space.lg }} />
      ) : null}
      {note ? <Text style={[type.footnote, { color: colors.danger, marginBottom: space.md }]}>{note}</Text> : null}
      <Text style={type.eyebrow}>{results ? 'RESULTS' : banner ? 'FROM YOUR FILMS' : 'YOUR FILMS'}</Text>
      {searching ? (
        <View style={styles.searching}>
          {[0, 1, 2].map((i) => <SkeletonPoster key={i} width={(width - size.gutter * 2 - GAP * 2) / 3} />)}
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{
        title: banner ? 'Choose Banner' : profile.favourites[slot] ? 'Change Favourite' : 'Add a Favourite',
        headerSearchBarOptions: {
          placeholder: banner ? 'Search any film' : 'Search films',
          hideWhenScrolling: false,
          onChangeText: (e) => setQuery(e.nativeEvent.text),
          onCancelButtonPress: () => setQuery(''),
        },
      }} />
      <FlatList
        key={cols}
        data={items}
        numColumns={cols}
        keyExtractor={(i) => i.imdbID}
        style={styles.screen}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={styles.content}
        columnWrapperStyle={{ gap: GAP }}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={[type.subheadline, styles.empty]}>
          {results ? 'No films found.' : banner ? 'Search for any film to use its artwork.' : 'Log some films, or search for one.'}
        </Text>}
        renderItem={({ item }) => {
          const art = wide ? item.backdrop : item.poster;
          return (
            <PressableScale onPress={() => choose(item)} haptic="select" scale={TILE_PRESS_SCALE} accessibilityRole="button" accessibilityLabel={item.title}
              style={{ width: tileW, marginBottom: GAP }}>
              <View style={[styles.tile, { height: wide ? tileW * 0.5625 : tileW * 1.5 }, current === item.imdbID && styles.selected]}>
                {art ? <Image cachePolicy={imageCache} source={art} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={item.imdbID} />
                  : <Text style={styles.fallback} numberOfLines={3}>{item.title}</Text>}
                {busy === item.imdbID ? <Skeleton style={StyleSheet.absoluteFill} radius={radius.poster} /> : null}
              </View>
              {wide ? <Text style={[type.footnote, { marginTop: 4 }]} numberOfLines={1}>{item.title}</Text> : null}
            </PressableScale>
          );
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: size.gutter, paddingBottom: 48 },
  header: { paddingTop: space.md, paddingBottom: space.md },
  tile: {
    borderRadius: radius.poster, overflow: 'hidden', backgroundColor: colors.surfaceRaised,
    alignItems: 'center', justifyContent: 'center',
  },
  selected: { borderWidth: 2, borderColor: colors.accent },
  fallback: { ...type.caption, color: colors.text, textAlign: 'center', padding: space.sm },
  searching: { flexDirection: 'row', gap: GAP, marginTop: space.md },
  busy: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: space.xxl },
});
