import RNMaskedView from '@react-native-masked-view/masked-view';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ComponentType, type ReactElement } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type ViewProps } from 'react-native';
import Animated, { FadeIn, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { Button, colors, imageCache, PressableScale, space, type } from '@/design';
import { formatRuntime, getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import type { FilmDetails } from '@/lib/types';
import { openAddToList, useListsEnabled } from '@/modules/lists';

import type { HeroFilm } from './hero';
import { StretchyBackdrop } from './stretchy';
import { imdbIdFor } from './tmdb';
import { TitleArt } from './title-art';

const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

/** Hero height as a share of the screen. */
export const TONIGHT_SHARE = 0.62;

/**
 * Tonight's pick, full bleed under the status bar: a sharp backdrop that melts into a blurred copy
 * of itself toward every edge, then the title, one quiet line (year · runtime · rating) and two
 * buttons: a warm-white Watch Tonight pill (film page) and a glass Add to List.
 * Pulling down stretches the art; scrolling up drifts it at half speed and fades the words out.
 */
export function TonightHero({ film, scrollY }: { film: HeroFilm; scrollY: SharedValue<number> }) {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const heroH = Math.round(height * TONIGHT_SHARE);
  const { get, update, remove } = useLog();
  const listsOn = useListsEnabled();
  const [details, setDetails] = useState<{ key: string; film: FilmDetails } | null>(null);
  const key = film.imdbID ?? String(film.tmdbId);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = film.imdbID ?? (film.tmdbId != null ? await imdbIdFor(film.tmdbId) : null);
      if (!id) return;
      const full = await getFilm(id).catch(() => null);
      if (full && !cancelled) setDetails({ key, film: full });
    })();
    return () => { cancelled = true; };
  }, [key, film.imdbID, film.tmdbId]);

  const full = details?.key === key ? details.film : null;
  const imdbID = full?.imdbID ?? film.imdbID;
  const entry = imdbID ? get(imdbID) : undefined;
  // Content rating when there is one, else the IMDb score (same rule as Party's Spotlight).
  const rating = full?.rated && full.rated !== 'N/A' ? full.rated : full?.imdbRating ? `★ ${full.imdbRating}` : null;
  const meta = [film.year, formatRuntime(full?.runtimeMinutes ?? null), rating].filter(Boolean).join(' · ');

  const openFilm = async () => {
    const id = imdbID ?? (film.tmdbId != null ? await imdbIdFor(film.tmdbId) : null);
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
  };
  const addToList = async () => {
    const id = imdbID ?? (film.tmdbId != null ? await imdbIdFor(film.tmdbId) : null);
    openAddToList([{
      imdbID: id, tmdbId: film.tmdbId, title: film.title, year: film.year,
      poster: film.poster, backdrop: film.backdrop, genres: film.genres,
    }]);
  };
  const onList = entry?.status === 'watchlist';
  const toggleWatchlist = () => {
    if (!full) return;
    if (onList) remove(full.imdbID);
    else if (!entry) update(full, { status: 'watchlist', rating: null });
  };

  // Words fade as the hero scrolls away, on the UI thread.
  const wordsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, heroH * 0.45], [1, 0], 'clamp'),
    transform: [{ translateY: interpolate(scrollY.value, [0, heroH], [0, -heroH * 0.12], 'clamp') }],
  }));

  const art = film.backdrop ?? film.poster;
  return (
    <View style={{ height: heroH }}>
      <PressableScale onPress={openFilm} haptic="tap" scale={1} style={StyleSheet.absoluteFill}
        accessibilityRole="button" accessibilityLabel={`${film.title}, details`}>
        <StretchyBackdrop scrollY={scrollY} height={heroH}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface }]} />
          {art ? (
            <>
              {/* The soft frame: the same art, heavily blurred, fills every edge. */}
              <Image key={`b-${key}`} cachePolicy={imageCache} source={art} style={StyleSheet.absoluteFill}
                contentFit="cover" blurRadius={36} transition={500} />
              {/* The sharp art, faded out toward the top, sides and bottom so it melts into the blur. */}
              <MaskedView style={StyleSheet.absoluteFill} maskElement={
                <LinearGradient colors={['transparent', '#000', '#000', 'transparent']} locations={[0.02, 0.22, 0.62, 0.92]}
                  style={StyleSheet.absoluteFill} />
              }>
                <MaskedView style={StyleSheet.absoluteFill} maskElement={
                  <LinearGradient colors={['transparent', '#000', '#000', 'transparent']} locations={[0, 0.16, 0.84, 1]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                }>
                  <Image key={`s-${key}`} cachePolicy={imageCache} source={art} style={StyleSheet.absoluteFill}
                    contentFit="cover" transition={500} />
                </MaskedView>
              </MaskedView>
            </>
          ) : null}
          {/* Light at the top keeps the wordmark and status bar readable; the bottom sinks into the page. */}
          <LinearGradient
            colors={['rgba(11,11,13,0.55)', 'rgba(11,11,13,0)', 'rgba(11,11,13,0)', 'rgba(11,11,13,0.7)', colors.background]}
            locations={[0, 0.24, 0.5, 0.8, 1]}
            style={StyleSheet.absoluteFill}
          />
        </StretchyBackdrop>
      </PressableScale>

      <Animated.View key={key} entering={FadeIn.duration(420)} style={[styles.words, wordsStyle]} pointerEvents="box-none">
        <PressableScale onPress={openFilm} haptic="tap" style={styles.titleArt} accessibilityRole="button" accessibilityLabel={film.title}>
          <TitleArt title={film.title} imdbID={film.imdbID} tmdbId={film.tmdbId} maxWidth={260} maxHeight={96} />
        </PressableScale>
        {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
        <View style={styles.buttons}>
          <Button title="Watch Tonight" icon="play.tv.fill" variant="primary" flex onPress={openFilm} haptic="press" />
          {listsOn ? (
            <Button title="Add to List" icon="text.badge.plus" variant="glass" flex onPress={addToList} haptic="tap" />
          ) : entry?.status === 'watched' ? (
            <Button title="Watched" icon="checkmark" variant="glass" flex disabled />
          ) : (
            <Button title="Watchlist" icon={onList ? 'checkmark' : 'plus'} variant="glass" flex disabled={!full}
              onPress={toggleWatchlist} haptic={onList ? 'press' : 'success'} />
          )}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.xl, alignItems: 'center' },
  titleArt: { alignSelf: 'center' },
  meta: { ...type.subheadline, fontWeight: '500', color: colors.metaOnArt, marginTop: space.md, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: space.lg, alignSelf: 'stretch' },
});
