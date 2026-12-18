import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, colors, GlassSurface, PressableScale, size, Skeleton, space, type } from '@/design';
import { formatRuntime } from '@/lib/api';
import { DiscoveryQueueBubble } from '@/modules/find-tonight';
import { openAddToList, useListsEnabled } from '@/modules/lists';

import { EdgeBlurArt } from '../../edge-blur-art';
import { Welcome } from '../../hero';
import { StretchyBackdrop } from '../../stretchy';
import { filmFacts, imdbIdFor, type FilmFacts } from '../../tmdb';
import { TitleArt } from '../../title-art';
import type { FeedFilm } from '../../use-home-feed';
import { useDiscover } from '../context';
import { usePickOfTheDay } from './use-pick';

export { PickOfTheDayPosterSection } from './poster-card';

/** Height of the artwork as a share of the screen (the original Tonight hero, PR 85, used 0.62). */
const ART_SHARE = 0.64;
/** Where the words start, as a share of the artwork's height: the top part is all artwork. */
const WORDS_AT = 0.5;
/** Room the floating SeenIt header needs below the status bar, when there is no artwork under it. */
const HEADER_ROOM = 88;

/**
 * Pick of the Day, full bleed (Mathieu, 2026-12-18, back to the original Tonight hero): the film's
 * artwork rises under the status bar and the notch, sharp in the middle and melting into a blur
 * toward every edge, then sinks into the page. The SeenIt header floats over it (screen.tsx). Over
 * the lower artwork: a glass "Pick of the Day" label, the title logo, year · runtime · rating, the
 * logline, warm-white Details and glass Add to List, and under them the large glass Discovery Queue
 * bubble. Pull down stretches the art; scrolling drifts it at half speed and fades the words.
 * The earlier poster-right card (PR 90) lives on in poster-card.tsx behind its own switch.
 */
export function PickOfTheDaySection() {
  const { film, loading } = usePickOfTheDay();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const artH = Math.round(height * ART_SHARE);
  if (film) return <PickHero film={film} artH={artH} />;
  return (
    <View>
      {loading ? (
        <Skeleton width={width} height={artH} radius={0} />
      ) : (
        <Welcome top={insets.top + HEADER_ROOM - 48} />
      )}
      <View style={styles.queueAlone}><DiscoveryQueueBubble /></View>
    </View>
  );
}

function PickHero({ film, artH }: { film: FeedFilm; artH: number }) {
  const router = useRouter();
  const { scrollY } = useDiscover();
  const listsOn = useListsEnabled();
  const { width } = useWindowDimensions();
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

  // The title block fades and lifts a little as the hero scrolls away, on the UI thread.
  const wordsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, artH * 0.5], [1, 0], 'clamp'),
    transform: [{ translateY: interpolate(scrollY.value, [0, artH], [0, -artH * 0.1], 'clamp') }],
  }));

  const art = film.backdrop ?? film.poster;
  const key = String(film.tmdbId);
  return (
    <View style={{ minHeight: artH }}>
      {/* The artwork: full bleed, under the status bar, fading into the page at the bottom. */}
      <PressableScale onPress={openFilm} haptic="tap" scale={1} style={[styles.art, { height: artH }]}
        accessibilityRole="button" accessibilityLabel={`Pick of the Day: ${film.title}. Details`}>
        <StretchyBackdrop scrollY={scrollY} height={artH}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface }]} />
          {art ? <EdgeBlurArt uri={art} artKey={key} /> : null}
          {/* Dark at the top keeps the wordmark and status bar readable; the bottom sinks into the page. */}
          <LinearGradient
            colors={['rgba(11,11,13,0.6)', 'rgba(11,11,13,0)', 'rgba(11,11,13,0)', 'rgba(11,11,13,0.72)', colors.background]}
            locations={[0, 0.26, 0.42, 0.78, 1]}
            style={StyleSheet.absoluteFill}
          />
        </StretchyBackdrop>
      </PressableScale>

      <View style={[styles.content, { paddingTop: Math.round(artH * WORDS_AT) }]} pointerEvents="box-none">
        <Animated.View key={key} entering={FadeIn.duration(420)} style={[styles.words, wordsStyle]} pointerEvents="box-none">
          <View style={styles.label}>
            <GlassSurface style={[StyleSheet.absoluteFill, styles.pill]} intensity={30} />
            <SymbolView name="sparkles" size={12} weight="bold" tintColor={colors.accent} />
            <Text style={styles.labelText}>Pick of the Day</Text>
          </View>
          <PressableScale onPress={openFilm} haptic="tap" style={styles.title} accessibilityRole="button" accessibilityLabel={film.title}>
            <TitleArt title={film.title} tmdbId={film.tmdbId} maxWidth={Math.min(280, width - size.gutter * 2)} maxHeight={96} />
          </PressableScale>
          {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
          {f?.logline ? <Text style={styles.logline} numberOfLines={3}>{f.logline}</Text> : null}
          {film.reason ? <Text style={styles.reason} numberOfLines={1}>{film.reason}</Text> : null}
        </Animated.View>

        <View style={styles.buttons}>
          <Button title="Details" icon="info.circle.fill" variant="primary" flex onPress={openFilm} haptic="press" />
          {listsOn ? <Button title="Add to List" icon="text.badge.plus" variant="glass" flex onPress={addToList} haptic="tap" /> : null}
        </View>

        <View style={styles.queue}><DiscoveryQueueBubble /></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 0, left: 0, right: 0 },
  content: { paddingHorizontal: size.gutter },
  words: { alignItems: 'center' },
  label: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, height: 28, borderRadius: 14, overflow: 'hidden',
  },
  pill: { borderRadius: 14 },
  labelText: { ...type.footnote, fontWeight: '600', color: colors.text },
  title: { marginTop: space.md, alignSelf: 'center' },
  meta: { ...type.subheadline, fontWeight: '500', color: colors.metaOnArt, marginTop: space.md, textAlign: 'center' },
  logline: { ...type.subheadline, color: colors.textOnArt, marginTop: space.sm, textAlign: 'center', paddingHorizontal: space.sm },
  reason: { ...type.caption, fontWeight: '500', color: colors.metaOnArt, opacity: 0.8, marginTop: 6, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: space.lg },
  queue: { marginTop: space.lg },
  queueAlone: { marginTop: space.lg, paddingHorizontal: size.gutter },
});
