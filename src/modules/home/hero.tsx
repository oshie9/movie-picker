import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { Button, colors, space, type } from '@/design';
import { formatRuntime, getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import type { FilmDetails } from '@/lib/types';

import { StretchyBackdrop } from './stretchy';
import { imdbIdFor } from './tmdb';
import { TitleArt } from './title-art';

export const HERO_HEIGHT = 600;

export type HeroFilm = {
  title: string;
  year: string;
  genres: string[];
  backdrop: string | null;
  poster: string | null;
  /** Shown until the IMDb logline has loaded. */
  overview?: string;
  imdbID?: string;
  tmdbId?: number;
};

/** Full-bleed banner at the top of Home: backdrop, title logo, details row, IMDb logline, pill buttons. */
export function Hero({ film, eyebrow, scrollY }: { film: HeroFilm; eyebrow: string; scrollY: SharedValue<number> }) {
  const router = useRouter();
  const { get, update, remove } = useLog();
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
  const entry = full ? get(full.imdbID) : undefined;
  const onList = entry?.status === 'watchlist';
  const meta = [
    film.year,
    full?.genres[0] ?? film.genres[0],
    formatRuntime(full?.runtimeMinutes ?? null),
    full?.rated,
  ].filter(Boolean).join(' · ');
  const logline = full?.logline ?? film.overview;

  const toggleWatchlist = () => {
    if (!full) return;
    if (onList) remove(full.imdbID);
    else if (!entry) update(full, { status: 'watchlist', rating: null });
  };

  return (
    <View style={styles.hero}>
      <StretchyBackdrop scrollY={scrollY} height={HERO_HEIGHT}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface }]} />
        {film.backdrop || film.poster ? (
          <Image source={film.backdrop ?? film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        ) : null}
        <LinearGradient
          colors={['rgba(11,11,13,0.15)', 'rgba(11,11,13,0)', 'rgba(11,11,13,0.8)', colors.background]}
          locations={[0, 0.25, 0.65, 1]}
          style={StyleSheet.absoluteFill}
        />
      </StretchyBackdrop>
      <View style={styles.body}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <View style={styles.titleArt}>
          <TitleArt title={film.title} imdbID={film.imdbID} tmdbId={film.tmdbId} maxWidth={300} maxHeight={120} />
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.meta}>{meta}</Text>
          {full?.imdbRating ? (
            <Text style={styles.meta}><Text style={{ color: colors.accent }}>★</Text> {full.imdbRating}</Text>
          ) : null}
        </View>
        {logline ? <Text style={styles.logline} numberOfLines={3}>{logline}</Text> : null}
        <View style={styles.buttons}>
          <Button title="Details" variant="primary" flex
            onPress={() => full && router.push({ pathname: '/film/[id]', params: { id: full.imdbID } })} haptic="tap" />
          {entry?.status === 'watched' ? (
            <Button title="Watched" icon="checkmark" variant="onArt" flex disabled />
          ) : (
            <Button title="Watchlist" icon={onList ? 'checkmark' : 'plus'} variant="onArt" flex disabled={!full}
              onPress={toggleWatchlist} haptic={onList ? 'press' : 'success'} />
          )}
        </View>
      </View>
    </View>
  );
}

/** First-run banner when nothing is logged and no recommendations are available. */
export function Welcome({ top }: { top: number }) {
  const router = useRouter();
  return (
    <View style={[styles.welcome, { paddingTop: top + 48 }]}>
      <Text style={styles.title}>Your films, all in one place</Text>
      <Text style={styles.welcomeText}>
        Rate a few films you love and this page fills with picks made for you. Then choose tonight’s film with friends.
      </Text>
      <Button title="Log your first film" variant="primary" style={{ alignSelf: 'flex-start' }}
        onPress={() => router.push('/library')} haptic="tap" />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: HERO_HEIGHT, justifyContent: 'flex-end' },
  body: { paddingHorizontal: space.xl, paddingBottom: space.sm },
  eyebrow: { ...type.eyebrow, color: colors.accent },
  titleArt: { marginTop: space.md, alignItems: 'flex-start' },
  title: { ...type.display, marginTop: space.sm },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.sm },
  meta: { ...type.subheadline, fontWeight: '500', color: colors.metaOnArt },
  logline: { ...type.subheadline, color: colors.textOnArt, marginTop: space.md },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 18 },
  welcome: { paddingHorizontal: space.xl, gap: space.lg },
  welcomeText: { ...type.callout, lineHeight: 23, color: colors.textSecondary },
});
