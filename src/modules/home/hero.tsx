import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { Button, colors, PressableScale, space, type } from '@/design';
import { formatRuntime, getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import type { FilmDetails } from '@/lib/types';

import { StretchyBackdrop } from './stretchy';
import { imdbIdFor } from './tmdb';
import { TitleArt } from './title-art';

/** Banner height as a share of the screen, matching the Profile banner. */
export const BANNER_SHARE = 0.25;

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

type Props = {
  film: HeroFilm;
  eyebrow: string;
  /** Why this film, e.g. "Because you loved Arrival". */
  reason?: string;
  scrollY: SharedValue<number>;
  /** Starts a party with tonight's picks. */
  onParty?: () => void;
};

/**
 * For You Tonight: a short cinematic banner (a quarter of the screen, like Profile) with the title
 * logo overlapping its lower edge, the reason it was picked, details, logline, and Watchlist / Party.
 * Tap the artwork or title for the film page.
 */
export function Hero({ film, eyebrow, reason, scrollY, onParty }: Props) {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const bannerH = Math.round(height * BANNER_SHARE);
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
  const openDetails = () => full && router.push({ pathname: '/film/[id]', params: { id: full.imdbID } });

  const toggleWatchlist = () => {
    if (!full) return;
    if (onList) remove(full.imdbID);
    else if (!entry) update(full, { status: 'watchlist', rating: null });
  };

  return (
    <View>
      <PressableScale onPress={openDetails} haptic="tap" scale={1} style={{ height: bannerH }}
        accessibilityRole="button" accessibilityLabel={`${film.title}, details`}>
        <StretchyBackdrop scrollY={scrollY} height={bannerH}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface }]} />
          {film.backdrop || film.poster ? (
            <Image source={film.backdrop ?? film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
          ) : null}
          <LinearGradient
            colors={['rgba(11,11,13,0.15)', 'rgba(11,11,13,0)', 'rgba(11,11,13,0.75)', colors.background]}
            locations={[0, 0.3, 0.75, 1]}
            style={StyleSheet.absoluteFill}
          />
        </StretchyBackdrop>
      </PressableScale>
      <View style={styles.body}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <PressableScale onPress={openDetails} haptic="tap" style={styles.titleArt} accessibilityRole="button" accessibilityLabel={film.title}>
          <TitleArt title={film.title} imdbID={film.imdbID} tmdbId={film.tmdbId} maxWidth={280} maxHeight={90} />
        </PressableScale>
        {reason ? <Text style={styles.reason} numberOfLines={1}>{reason}</Text> : null}
        <View style={styles.metaRow}>
          <Text style={styles.meta}>{meta}</Text>
          {full?.imdbRating ? (
            <Text style={styles.meta}><Text style={{ color: colors.accent }}>★</Text> {full.imdbRating}</Text>
          ) : null}
        </View>
        {logline ? <Text style={styles.logline} numberOfLines={2}>{logline}</Text> : null}
        <View style={styles.buttons}>
          {entry?.status === 'watched' ? (
            <Button title="Watched" icon="checkmark" variant="primary" flex disabled />
          ) : (
            <Button title="Watchlist" icon={onList ? 'checkmark' : 'plus'} variant="primary" flex disabled={!full}
              onPress={toggleWatchlist} haptic={onList ? 'press' : 'success'} />
          )}
          {onParty ? <Button title="Party" icon="person.3.fill" variant="onArt" flex onPress={onParty} haptic="tap" /> : null}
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
  body: { paddingHorizontal: space.xl, marginTop: -36 },
  eyebrow: { ...type.eyebrow, color: colors.accent },
  titleArt: { marginTop: space.sm, alignSelf: 'flex-start' },
  reason: { ...type.subheadline, fontWeight: '600', color: colors.text, marginTop: space.sm },
  title: { ...type.display, marginTop: space.sm },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.sm },
  meta: { ...type.subheadline, fontWeight: '500', color: colors.metaOnArt },
  logline: { ...type.subheadline, color: colors.textOnArt, marginTop: space.sm },
  buttons: { flexDirection: 'row', gap: 10, marginTop: space.lg },
  welcome: { paddingHorizontal: space.xl, gap: space.lg },
  welcomeText: { ...type.callout, lineHeight: 23, color: colors.textSecondary },
});
