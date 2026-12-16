import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';

import { StarRating } from '@/components/star-rating';
import { colors, radius, space } from '@/constants/theme';
import { formatRuntime, getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import type { FilmDetails } from '@/lib/types';
import { MoreLikeThis, StretchyBackdrop, TitleArt } from '@/modules/home';

const HERO_HEIGHT = 420;

export default function FilmScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [result, setResult] = useState<{ id: string; film?: FilmDetails; error?: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getFilm(id)
      .then((film) => !cancelled && setResult({ id, film }))
      .catch((e) => !cancelled && setResult({ id, error: e instanceof Error ? e.message : 'Could not load film' }));
    return () => { cancelled = true; };
  }, [id]);

  const current = result?.id === id ? result : null;
  if (current?.error) return <View style={styles.center}><Text style={styles.muted}>{current.error}</Text></View>;
  const film = current?.film;
  if (!film) return <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>;
  return <FilmBody film={film} />;
}

function FilmBody({ film }: { film: FilmDetails }) {
  const { get, update, remove } = useLog();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const entry = get(film.imdbID);
  const watched = entry?.status === 'watched';
  const onList = entry?.status === 'watchlist';
  const meta = [film.year, film.genres[0], formatRuntime(film.runtimeMinutes), film.rated].filter(Boolean).join(' · ');

  const toggleWatched = () =>
    watched ? remove(film.imdbID) : update(film, { status: 'watched' });
  const toggleWatchlist = () =>
    onList ? remove(film.imdbID) : update(film, { status: 'watchlist', rating: null });

  return (
    <Animated.ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={{ paddingBottom: 48 }}
      contentInsetAdjustmentBehavior="never" scrollEventThrottle={16}>
      <View style={styles.hero}>
        <StretchyBackdrop scrollY={scrollY} height={HERO_HEIGHT}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface }]} />
          {film.backdrop || film.poster ? (
            <Image source={film.backdrop ?? film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          ) : null}
          <LinearGradient colors={['rgba(11,11,13,0)', 'rgba(11,11,13,0.85)', colors.background]}
            locations={[0.35, 0.75, 1]} style={StyleSheet.absoluteFill} />
        </StretchyBackdrop>
        <View style={styles.heroBody}>
          <View style={styles.titleArt}>
            <TitleArt title={film.title} imdbID={film.imdbID} maxWidth={300} maxHeight={120} />
          </View>
          <Text style={styles.meta}>{meta}</Text>
          <View style={styles.ratings}>
            {film.imdbRating ? <Text style={styles.ratingText}><Text style={{ color: colors.accent }}>★</Text> {film.imdbRating} IMDb</Text> : null}
            {film.rottenTomatoes ? <Text style={[styles.ratingText, { color: '#D1D1D6' }]}>{film.rottenTomatoes} Rotten Tomatoes</Text> : null}
          </View>
        </View>
      </View>

      <View style={styles.body}>
        {film.logline ? (
          <>
            <Text style={styles.label}>LOGLINE · FROM IMDB</Text>
            <Text style={styles.logline}>{film.logline}</Text>
          </>
        ) : null}

        <View style={styles.actions}>
          <Pressable onPress={toggleWatched} style={[styles.action, watched ? styles.actionOn : styles.actionOff]}
            accessibilityRole="button" accessibilityState={{ selected: watched }}>
            <Text style={[styles.actionText, watched && { color: colors.onAccent }]}>{watched ? '✓ Watched' : 'Mark watched'}</Text>
          </Pressable>
          <Pressable onPress={toggleWatchlist} style={[styles.action, styles.actionOff]}
            accessibilityRole="button" accessibilityState={{ selected: onList }}>
            <Text style={styles.actionText}>{onList ? '✓ Watchlist' : '+ Watchlist'}</Text>
          </Pressable>
          <Pressable onPress={() => update(film, { favorite: !entry?.favorite })} style={styles.fav}
            accessibilityRole="button" accessibilityLabel="Favorite" accessibilityState={{ selected: !!entry?.favorite }}>
            <Text style={{ fontSize: 20, color: entry?.favorite ? colors.accent : colors.text }}>{entry?.favorite ? '♥' : '♡'}</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Your rating</Text>
            <Text style={styles.cardValue}>{entry?.rating ? `${entry.rating} / 5` : 'Not rated'}</Text>
          </View>
          <StarRating value={entry?.rating ?? null} onChange={(rating) => update(film, { rating, status: 'watched' })} size={52} />
          <Text style={styles.hint}>Tap the left half of a star for a half rating.</Text>
        </View>

        <View style={styles.facts}>
          <Fact value={formatRuntime(film.runtimeMinutes)} label="Runtime" />
          <Fact value={film.year} label="Release year" />
          <Fact value={film.director} label="Director" />
          <Fact value={film.actors.slice(0, 2).join(', ')} label="Starring" />
          <Fact value={film.writer} label="Writer" />
          <Fact value={film.genres.join(', ')} label="Genres" />
        </View>
      </View>

      <MoreLikeThis imdbID={film.imdbID} />
    </Animated.ScrollView>
  );
}

function Fact({ value, label }: { value: string | null; label: string }) {
  if (!value) return null;
  return (
    <View style={styles.fact}>
      <Text style={styles.factValue} numberOfLines={2}>{value}</Text>
      <Text style={styles.factLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, padding: space.xl },
  muted: { color: colors.textSecondary, fontSize: 15, textAlign: 'center' },
  hero: { height: HERO_HEIGHT, justifyContent: 'flex-end' },
  heroBody: { paddingHorizontal: space.xl },
  titleArt: { alignItems: 'flex-start' },
  meta: { fontSize: 14, color: '#D1D1D6', marginTop: 10 },
  ratings: { flexDirection: 'row', gap: space.lg, marginTop: space.sm },
  ratingText: { fontSize: 13, fontWeight: '600', color: colors.text },
  body: { paddingHorizontal: space.xl },
  label: { marginTop: 18, fontSize: 11, fontWeight: '700', letterSpacing: 1.3, color: colors.textSecondary },
  logline: { marginTop: 6, fontSize: 16, lineHeight: 23, color: '#E4E4E8' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  action: { flex: 1, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  actionOn: { backgroundColor: colors.text },
  actionOff: { backgroundColor: colors.surfaceRaised },
  actionText: { fontSize: 15, fontWeight: '700', color: colors.text },
  fav: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  card: { marginTop: space.lg, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: 10 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  cardValue: { fontSize: 15, fontWeight: '700', color: colors.accent },
  hint: { fontSize: 12, color: colors.textSecondary },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space.lg },
  fact: { width: '48%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.md, paddingVertical: space.md, paddingHorizontal: 14 },
  factValue: { fontSize: 15, fontWeight: '600', color: colors.text },
  factLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});
