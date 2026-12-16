import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { colors, radius, space } from '@/constants/theme';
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
          <Pressable
            style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}
            onPress={() => full && router.push({ pathname: '/film/[id]', params: { id: full.imdbID } })}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>Details</Text>
          </Pressable>
          {entry?.status === 'watched' ? (
            <View style={[styles.button, styles.secondary]}>
              <Text style={styles.secondaryText}>✓ Watched</Text>
            </View>
          ) : (
            <Pressable
              style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}
              onPress={toggleWatchlist}
              accessibilityRole="button"
              accessibilityState={{ selected: onList, disabled: !full }}
            >
              <Text style={styles.secondaryText}>{onList ? '✓ Watchlist' : '+ Watchlist'}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

/** First-run banner when nothing is logged and no recommendations are available. */
export function Welcome({ top }: { top: number }) {
  return (
    <View style={[styles.welcome, { paddingTop: top + 48 }]}>
      <Text style={styles.title}>Your films, all in one place</Text>
      <Text style={styles.welcomeText}>
        Rate a few films you love and this page fills with picks made for you. Then choose tonight’s film with friends.
      </Text>
      <Link href="/library" asChild>
        <Pressable style={[styles.button, styles.primary, { alignSelf: 'flex-start', flex: 0, paddingHorizontal: 24 }]}>
          <Text style={styles.primaryText}>Log your first film</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: HERO_HEIGHT, justifyContent: 'flex-end' },
  body: { paddingHorizontal: space.xl, paddingBottom: space.sm },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5, color: colors.accent },
  titleArt: { marginTop: space.md, alignItems: 'flex-start' },
  title: { fontSize: 40, lineHeight: 44, fontWeight: '800', letterSpacing: -0.8, color: colors.text, marginTop: space.sm },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.sm },
  meta: { fontSize: 14, fontWeight: '500', color: '#D1D1D6' },
  logline: { fontSize: 15, lineHeight: 21, color: '#E4E4E8', marginTop: space.md },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 18 },
  button: { height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', flex: 1 },
  primary: { backgroundColor: colors.text },
  primaryText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
  secondary: { backgroundColor: 'rgba(255,255,255,0.16)' },
  secondaryText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.75 },
  welcome: { paddingHorizontal: space.xl, gap: space.lg },
  welcomeText: { fontSize: 16, lineHeight: 23, color: colors.textSecondary },
});
