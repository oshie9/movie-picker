import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, interpolate, useAnimatedStyle } from 'react-native-reanimated';

import { Button, colors, GlassSurface, imageCache, PressableScale, shadow, size, Skeleton, space, TILE_PRESS_SCALE, type } from '@/design';
import { formatRuntime } from '@/lib/api';
import { openAddToList, useListsEnabled } from '@/modules/lists';

import { Welcome } from '../../hero';
import { filmFacts, imdbIdFor, type FilmFacts } from '../../tmdb';
import { TitleArt } from '../../title-art';
import type { FeedFilm } from '../../use-home-feed';
import { useDiscover } from '../context';
import { usePickOfTheDay } from './use-pick';

const RADIUS = 28;
/** How far the blurred art drifts against the scroll, as a share of the card height. */
const PARALLAX = 0.1;
const PAD = space.lg;

function useCardSize() {
  const { width, height } = useWindowDimensions();
  const w = width - size.gutter * 2;
  return { w, h: Math.round(Math.min(w * 0.95, Math.max(300, height * 0.4))) };
}

/**
 * Pick of the Day: one film chosen for your taste, the same all day. A compact card (about 40% of the
 * screen): the film's poster on the right, casting a shadow; on the left a glass "Pick of the Day"
 * label, the title logo, one quiet line (year · runtime · rating) and the logline under it, all over
 * a soft, tinted blur of the same poster. Warm-white Details and glass Add to List along the bottom.
 */
export function PickOfTheDayPosterSection() {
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

  const posterH = h - PAD * 2 - size.button - space.md;
  const posterW = Math.round(posterH * (2 / 3));
  const textW = w - PAD * 3 - posterW;
  const art = film.poster ?? film.backdrop;
  return (
    <View style={[styles.wrap, shadow.card]}>
      <PressableScale onPress={openFilm} haptic="tap" scale={TILE_PRESS_SCALE} style={[styles.card, { width: w, height: h }]}
        accessibilityRole="button" accessibilityLabel={`Pick of the Day: ${film.title}. Details`}>
        <Animated.View style={[styles.art, { top: -h * PARALLAX, bottom: -h * PARALLAX }, artStyle]}>
          {art ? <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} cachePolicy={imageCache} transition={300} /> : null}
        </Animated.View>
        {/* Tints the blur down so the words read, darker on the left where they sit. */}
        <LinearGradient colors={['rgba(11,11,13,0.82)', 'rgba(11,11,13,0.55)', 'rgba(11,11,13,0.35)']} locations={[0, 0.55, 1]}
          start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <LinearGradient colors={['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)']} locations={[0, 0.4]}
          style={StyleSheet.absoluteFill} pointerEvents="none" />

        <Animated.View key={film.tmdbId} entering={FadeIn.duration(420)} style={styles.body} pointerEvents="box-none">
          <View style={styles.top} pointerEvents="box-none">
            <View style={[styles.words, { width: textW }]}>
              <View style={styles.label}>
                <GlassSurface style={[StyleSheet.absoluteFill, styles.pill]} intensity={30} />
                <SymbolView name="sparkles" size={12} weight="bold" tintColor={colors.accent} />
                <Text style={styles.labelText}>Pick of the Day</Text>
              </View>
              <View style={styles.title}>
                <TitleArt title={film.title} tmdbId={film.tmdbId} maxWidth={textW} maxHeight={56}
                  textStyle={styles.titleText} />
              </View>
              {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
              {f?.logline ? <Text style={styles.logline} numberOfLines={3}>{f.logline}</Text> : null}
              {film.reason ? <Text style={styles.reason} numberOfLines={1}>{film.reason}</Text> : null}
            </View>
            <View style={[styles.posterShadow, shadow.card, { width: posterW, height: posterH }]}>
              <View style={styles.poster}>
                {film.poster ? <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy={imageCache} transition={300} /> : null}
                <LinearGradient colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
              </View>
            </View>
          </View>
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
  body: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, padding: PAD, justifyContent: 'space-between' },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  words: { justifyContent: 'center' },
  label: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, height: 28, borderRadius: 14, overflow: 'hidden',
  },
  pill: { borderRadius: 14 },
  labelText: { ...type.footnote, fontWeight: '600', color: colors.text },
  title: { marginTop: space.md, alignItems: 'flex-start' },
  titleText: { ...type.title2, fontWeight: '800', textAlign: 'left' },
  meta: { ...type.footnote, fontWeight: '600', color: colors.metaOnArt, marginTop: space.sm },
  logline: { ...type.footnote, color: colors.text, opacity: 0.9, marginTop: 6 },
  reason: { ...type.caption, fontWeight: '500', color: colors.metaOnArt, opacity: 0.8, marginTop: 6 },
  posterShadow: { borderRadius: 12 },
  poster: { flex: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  buttons: { flexDirection: 'row', gap: 10 },
});
