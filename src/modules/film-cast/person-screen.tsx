import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, colors, haptics, PressableScale, radius, Skeleton, SkeletonText, space, TILE_PRESS_SCALE, type, imageCache } from '@/design';
import { imdbIdFor, tmdb, TMDB_IMG } from '@/modules/film-core';

type Credit = { id: number; title?: string; release_date?: string; poster_path?: string | null; vote_count?: number; job?: string; character?: string };
type RawPerson = {
  name: string;
  known_for_department?: string;
  biography?: string;
  profile_path?: string | null;
  movie_credits?: { cast: Credit[]; crew: Credit[] };
};
type Film = { id: number; title: string; year: string; poster: string; role: string; votes: number };
type Loaded = { id: string; person: RawPerson | null; films: Film[] };

/** Everyone's best-known films first: cast and crew credits merged, sorted by how many people rated them. */
function filmsOf(p: RawPerson): Film[] {
  const byId = new Map<number, Film>();
  const add = (c: Credit, role: string) => {
    if (!c.poster_path || !c.title) return;
    const prev = byId.get(c.id);
    if (prev) { if (!prev.role.includes(role)) prev.role = `${prev.role}, ${role}`; return; }
    byId.set(c.id, { id: c.id, title: c.title, year: c.release_date?.slice(0, 4) ?? '', poster: `${TMDB_IMG}/w342${c.poster_path}`, role, votes: c.vote_count ?? 0 });
  };
  p.movie_credits?.crew.filter((c) => c.job === 'Director').forEach((c) => add(c, 'Director'));
  p.movie_credits?.cast.forEach((c) => add(c, c.character || 'Actor'));
  p.movie_credits?.crew.filter((c) => c.job === 'Screenplay' || c.job === 'Writer').forEach((c) => add(c, 'Writer'));
  return [...byId.values()].sort((a, b) => b.votes - a.votes).slice(0, 60);
}

/** A person's page: photo, name, short bio and a grid of their films. Tap a film to open it. */
export function PersonScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [data, setData] = useState<Loaded | null>(null);
  const [bioOpen, setBioOpen] = useState(false);
  const [opening, setOpening] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    tmdb<RawPerson>(`/person/${id}`, { append_to_response: 'movie_credits' }).then((person) => {
      if (!cancelled) setData({ id, person, films: person ? filmsOf(person) : [] });
    });
    return () => { cancelled = true; };
  }, [id, attempt]);

  const open = async (film: Film) => {
    if (opening) return;
    setOpening(film.id);
    const imdb = await imdbIdFor(film.id);
    setOpening(null);
    if (imdb) router.push({ pathname: '/film/[id]', params: { id: imdb } });
    else haptics.warning();
  };

  const current = data?.id === id ? data : null;
  const person = current?.person;
  const cols = 3;
  const gap = 10;
  const tileW = (width - space.xl * 2 - gap * (cols - 1)) / cols;

  const header = (
    <View style={[styles.head, { paddingTop: insets.top + 56 }]}>
      <View style={styles.photo}>
        {person?.profile_path ? (
          <Image cachePolicy={imageCache} source={`${TMDB_IMG}/h632${person.profile_path}`} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        ) : null}
      </View>
      <Text style={styles.name}>{person?.name ?? name ?? ''}</Text>
      {person?.known_for_department ? <Text style={type.subheadline}>{person.known_for_department}</Text> : null}
      {person?.biography ? (
        <PressableScale haptic="select" onPress={() => setBioOpen((o) => !o)} accessibilityRole="button"
          accessibilityLabel={bioOpen ? 'Show less' : 'Show full biography'}>
          <Text style={styles.bio} numberOfLines={bioOpen ? undefined : 4}>{person.biography}</Text>
          {!bioOpen ? <Text style={styles.more}>more</Text> : null}
        </PressableScale>
      ) : null}
      {current?.films.length ? <Text style={styles.films}>Films</Text> : null}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      {!current ? (
        <View style={[styles.screen, styles.head, { paddingTop: insets.top + 56 }]} accessibilityLabel="Loading">
          <Skeleton width={PHOTO} height={PHOTO} radius={PHOTO / 2} style={{ marginBottom: 10 }} />
          <Skeleton width={180} height={26} radius={6} />
          <SkeletonText lines={3} style={{ alignSelf: 'stretch', marginTop: 16 }} />
          <View style={styles.skeletonGrid}>
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} width={tileW} height={tileW * 1.5} radius={radius.poster} />)}
          </View>
        </View>
      ) : (
        <FlatList data={current.films} keyExtractor={(f) => `${f.id}`} numColumns={cols} ListHeaderComponent={header}
          style={styles.screen} contentInsetAdjustmentBehavior="never"
          columnWrapperStyle={{ gap, paddingHorizontal: space.xl }}
          contentContainerStyle={{ gap: 16, paddingBottom: insets.bottom + 40 }}
          initialNumToRender={12} windowSize={7}
          ListEmptyComponent={person ? <Text style={[type.subheadline, styles.empty]}>No films found.</Text> : (
            <View style={styles.offline}>
              <Text style={[type.subheadline, styles.empty]}>Couldn’t load this page. Check your connection.</Text>
              <Button title="Try Again" variant="secondary" onPress={() => { setData(null); setAttempt((a) => a + 1); }} />
            </View>
          )}
          renderItem={({ item }) => (
            <PressableScale haptic="tap" scale={TILE_PRESS_SCALE} style={{ width: tileW }} onPress={() => open(item)}
              accessibilityRole="button" accessibilityLabel={`${item.title} ${item.year}`}>
              <View style={[styles.poster, { height: tileW * 1.5 }]}>
                <Image cachePolicy={imageCache} source={item.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={item.poster} />
                {opening === item.id ? <View style={styles.busy}><ActivityIndicator color={colors.text} /></View> : null}
              </View>
              <Text style={styles.tileTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.tileMeta} numberOfLines={1}>{[item.year, item.role].filter(Boolean).join(' · ')}</Text>
            </PressableScale>
          )}
        />
      )}
    </>
  );
}

const PHOTO = 132;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  head: { alignItems: 'center', paddingHorizontal: space.xl, paddingBottom: 4, gap: 4 },
  photo: { width: PHOTO, height: PHOTO, borderRadius: PHOTO / 2, overflow: 'hidden', backgroundColor: colors.surfaceRaised, marginBottom: 10 },
  name: { ...type.title1, textAlign: 'center' },
  bio: { ...type.footnote, lineHeight: 19, color: colors.textOnArt, marginTop: 10 },
  more: { ...type.footnote, color: colors.accent, fontWeight: '600', textAlign: 'right' },
  films: { ...type.title3, alignSelf: 'flex-start', marginTop: space.lg },
  poster: { borderRadius: radius.poster, overflow: 'hidden', backgroundColor: colors.surface },
  busy: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  tileTitle: { ...type.footnote, fontWeight: '600', color: colors.text, marginTop: 6 },
  tileMeta: { ...type.caption, fontWeight: '400' },
  empty: { textAlign: 'center', marginTop: 20 },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space.xl, alignSelf: 'stretch' },
  offline: { alignItems: 'center', gap: 16, paddingHorizontal: space.xl },
});
