import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';

import { StarRating } from '@/components/star-rating';
import { Button, colors, IconButton, PressableScale, radius, space, type } from '@/design';
import { formatRuntime, getFilm } from '@/lib/api';
import { useLog, viewingsOf } from '@/lib/store';
import type { FilmDetails } from '@/lib/types';
import { MoreLikeThis, StretchyBackdrop, TitleArt } from '@/modules/home';
import { ReviewSection } from '@/modules/reviews';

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

/** "Watched twice · Watched Again": logs a dated rewatch so Profile counts every viewing. */
function Rewatch({ count, onPress }: { count: number; onPress: () => void }) {
  const times = count <= 1 ? 'Watched once' : count === 2 ? 'Watched twice' : `Watched ${count} times`;
  return (
    <View style={styles.rewatch}>
      <Text style={type.footnote}>{times}</Text>
      <PressableScale haptic="success" onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel="Log a rewatch today">
        <Text style={[type.footnote, { color: colors.accent, fontWeight: '600' }]}>Watched Again Today</Text>
      </PressableScale>
    </View>
  );
}

function FilmBody({ film }: { film: FilmDetails }) {
  const { get, update, remove, addViewing } = useLog();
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
            {film.rottenTomatoes ? <Text style={[styles.ratingText, { color: colors.metaOnArt }]}>{film.rottenTomatoes} Rotten Tomatoes</Text> : null}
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
          <Button title="Watched" icon={watched ? 'checkmark' : 'eye'} variant={watched ? 'primary' : 'secondary'} flex
            onPress={toggleWatched} haptic={watched ? 'press' : 'success'} />
          <Button title="Watchlist" icon={onList ? 'checkmark' : 'plus'} variant="secondary" flex
            onPress={toggleWatchlist} haptic={onList ? 'press' : 'success'} />
          <IconButton icon={entry?.favorite ? 'heart.fill' : 'heart'} glass={false} size={50}
            tint={entry?.favorite ? colors.love : colors.text} selected={!!entry?.favorite}
            accessibilityLabel="Favorite" onPress={() => update(film, { favorite: !entry?.favorite })} />
        </View>
        {entry && watched ? <Rewatch count={viewingsOf(entry).length} onPress={() => addViewing(film)} /> : null}

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Your rating</Text>
            <Text style={styles.cardValue}>{entry?.rating ? `${entry.rating} / 5` : 'Not rated'}</Text>
          </View>
          <StarRating value={entry?.rating ?? null} onChange={(rating) => update(film, { rating, status: 'watched' })} size={52} />
          <Text style={styles.hint}>Tap the left half of a star for a half rating.</Text>
          <ReviewSection entry={entry} />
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
  rewatch: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingHorizontal: 4 },
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, padding: space.xl },
  muted: { ...type.subheadline, textAlign: 'center' },
  hero: { height: HERO_HEIGHT, justifyContent: 'flex-end' },
  heroBody: { paddingHorizontal: space.xl },
  titleArt: { alignItems: 'flex-start' },
  meta: { ...type.subheadline, fontWeight: '500', color: colors.metaOnArt, marginTop: 10 },
  ratings: { flexDirection: 'row', gap: space.lg, marginTop: space.sm },
  ratingText: { ...type.footnote, fontWeight: '600', color: colors.text },
  body: { paddingHorizontal: space.xl },
  label: { ...type.eyebrow, marginTop: 18 },
  logline: { ...type.callout, lineHeight: 23, color: colors.textOnArt, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  card: { marginTop: space.lg, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: 10 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardTitle: type.headline,
  cardValue: { ...type.headline, color: colors.accent },
  hint: { ...type.footnote, fontSize: 12 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space.lg },
  fact: { width: '48%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.md, paddingVertical: space.md, paddingHorizontal: 14 },
  factValue: { ...type.subheadline, fontWeight: '600', color: colors.text },
  factLabel: { ...type.caption, fontWeight: '400', marginTop: 2 },
});
