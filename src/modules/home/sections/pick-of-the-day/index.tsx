import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, interpolate, useAnimatedStyle } from 'react-native-reanimated';

import { Button, colors, GlassSurface, PressableScale, shadow, size, Skeleton, space, TILE_PRESS_SCALE, type } from '@/design';
import { formatRuntime } from '@/lib/api';
import { openAddToList, useListsEnabled } from '@/modules/lists';

import { EdgeBlurArt } from '../../edge-blur-art';
import { Welcome } from '../../hero';
import { filmFacts, imdbIdFor, type FilmFacts } from '../../tmdb';
import { TitleArt } from '../../title-art';
import type { FeedFilm } from '../../use-home-feed';
import { useDiscover } from '../context';
import { usePickOfTheDay } from './use-pick';

const RADIUS = 28;
/** How far the art drifts against the scroll, as a share of the card height. */
const PARALLAX = 0.1;

function useCardSize() {
  const { width, height } = useWindowDimensions();
  const w = width - size.gutter * 2;
  return { w, h: Math.round(Math.min(w * 1.24, height * 0.56)) };
}

/**
 * Pick of the Day: one film chosen for your taste, the same all day. A rounded card with the PR 85
 * hero art (edge-blurred backdrop), a glass "Pick of the Day" label, the title logo, one quiet line
 * (year · runtime · rating) and two buttons: warm-white Details and glass Add to List.
 */
export function PickOfTheDaySection() {
  const { film, loading } = usePickOfTheDay();
  const { w, h } = useCardSize();
  if (!film) return loading ? <View style={styles.wrap}><Skeleton width={w} height={h} radius={RADIUS} /></View> : <Welcome top={-24} />;
  return <PickCard film={film} w={w} h={h} />;
}

function PickCard({ film, w, h }: { film: FeedFilm; w: number; h: number }) {
  const router = useRouter();
  const { scrollY } = useDiscover();
  const listsOn = useListsEnabled();
  const [facts, setFacts] = useState<{ id: number; facts: FilmFacts } | null>(null);

  useEffect(() => {
    let live = true;
    filmFacts(film.tmdbId).then((f) => { if (live) setFacts({ id: film.tmdbId, facts: f }); }).catch(() => {});
    return () => { live = false; };
  }, [film.tmdbId]);

  const f = facts?.id === film.tmdbId ? facts.facts : null;
  const rating = f?.certification ?? (film.voteAverage ? `★ ${film.voteAverage.toFixed(1)}` : null);
  const meta = [film.year, formatRuntime(f?.runtimeMinutes ?? null), rating].filter(Boolean).join(' · ');

  const openFilm = async () => {
    const id = await imdbIdFor(film.tmdbId);
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
  };
  const addToList = async () => {
    const id = await imdbIdFor(film.tmdbId);
    openAddToList([{ imdbID: id, tmdbId: film.tmdbId, title: film.title, year: film.year, poster: film.poster, backdrop: film.backdrop, genres: film.genres }]);
  };

  // The art drifts a little slower than the page, on the UI thread.
  const artStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(scrollY.value, [-h, 0, h], [-h * PARALLAX, 0, h * PARALLAX], 'clamp') }],
  }));

  const art = film.backdrop ?? film.poster;
  return (
    <View style={[styles.wrap, shadow.card]}>
      <PressableScale onPress={openFilm} haptic="tap" scale={TILE_PRESS_SCALE} style={[styles.card, { width: w, height: h }]}
        accessibilityRole="button" accessibilityLabel={`Pick of the Day: ${film.title}. Details`}>
        <Animated.View style={[styles.art, { top: -h * PARALLAX, bottom: -h * PARALLAX }, artStyle]}>
          {art ? <EdgeBlurArt uri={art} artKey={String(film.tmdbId)} vertical={[0, 0.12, 0.58, 0.95]} /> : null}
        </Animated.View>
        <LinearGradient colors={['rgba(11,11,13,0.35)', 'rgba(11,11,13,0)', 'rgba(11,11,13,0.55)', 'rgba(11,11,13,0.92)']}
          locations={[0, 0.22, 0.6, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />

        <View style={styles.label}>
          <GlassSurface style={[StyleSheet.absoluteFill, styles.pill]} intensity={30} />
          <SymbolView name="sparkles" size={12} weight="bold" tintColor={colors.accent} />
          <Text style={styles.labelText}>Pick of the Day</Text>
        </View>

        <Animated.View key={film.tmdbId} entering={FadeIn.duration(420)} style={styles.words} pointerEvents="box-none">
          <TitleArt title={film.title} tmdbId={film.tmdbId} maxWidth={w - 80} maxHeight={84} />
          {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
          {film.reason ? <Text style={styles.reason} numberOfLines={1}>{film.reason}</Text> : null}
          <View style={styles.buttons}>
            <Button title="Details" icon="info.circle.fill" variant="primary" flex onPress={openFilm} haptic="press" />
            {listsOn ? <Button title="Add to List" icon="text.badge.plus" variant="glass" flex onPress={addToList} haptic="tap" /> : null}
          </View>
        </Animated.View>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.lg, marginHorizontal: size.gutter, borderRadius: RADIUS },
  card: { borderRadius: RADIUS, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  art: { position: 'absolute', left: 0, right: 0 },
  label: {
    position: 'absolute', top: space.lg, left: space.lg, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, height: 30, borderRadius: 15, overflow: 'hidden',
  },
  pill: { borderRadius: 15 },
  labelText: { ...type.footnote, fontWeight: '600', color: colors.text },
  words: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, paddingTop: 0, alignItems: 'center' },
  meta: { ...type.subheadline, fontWeight: '500', color: colors.metaOnArt, marginTop: space.md, textAlign: 'center' },
  reason: { ...type.footnote, fontWeight: '500', color: colors.metaOnArt, opacity: 0.8, marginTop: 4, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: space.lg, alignSelf: 'stretch' },
});
