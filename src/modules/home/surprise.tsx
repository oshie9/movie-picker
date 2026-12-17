import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Button, colors, haptics, imageCache, PressableScale, radius, shadow, space, type } from '@/design';
import { useLog } from '@/lib/store';

import { filmKey } from './recommend';
import { useHidden } from './memory';
import { discoverFilms, GENRE_NAMES, imdbIdFor, type TmdbFilm } from './tmdb';

/** A great film outside your usual genres: rated 7.8+ by 1,500+ people. */
async function surprise(tasteIds: number[], exclude: Set<string>, hidden: Set<number>, last?: number): Promise<TmdbFilm | null> {
  const page = 1 + Math.floor(Math.random() * 5);
  const films = await discoverFilms({
    sort_by: 'vote_average.desc', 'vote_average.gte': '7.8', 'vote_count.gte': '1500',
    ...(tasteIds.length ? { without_genres: tasteIds.join(',') } : {}),
  }, [page]);
  const pool = films.filter((f) => !exclude.has(filmKey(f.title, f.year)) && !hidden.has(f.tmdbId) && f.tmdbId !== last);
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}

/** "Surprise Me": one tap, one great film from outside your taste, with why it's worth a try. */
export function SurpriseButton({ tasteIds }: { tasteIds: number[] }) {
  const [film, setFilm] = useState<TmdbFilm | null>(null);
  const [busy, setBusy] = useState(false);
  const { entries } = useLog();
  const hidden = useHidden();

  const roll = async () => {
    if (busy) return;
    setBusy(true);
    haptics.press();
    const f = await surprise(tasteIds, new Set(entries.map((e) => filmKey(e.title, e.year))), new Set(hidden), film?.tmdbId);
    setBusy(false);
    if (f) { haptics.success(); setFilm(f); }
  };

  const yours = tasteIds.map((id) => GENRE_NAMES[id]).filter(Boolean).slice(0, 2);
  return (
    <>
      <View style={styles.wrap}>
        <Button title="Surprise Me" icon="dice.fill" variant="secondary" busy={busy} onPress={roll} haptic={null} />
      </View>
      <Modal visible={!!film} transparent animationType="none" onRequestClose={() => setFilm(null)} statusBarTranslucent>
        {film ? <Card film={film} yours={yours} close={() => setFilm(null)} again={roll} busy={busy} /> : null}
      </Modal>
    </>
  );
}

function Card({ film, yours, close, again, busy }: { film: TmdbFilm; yours: string[]; close: () => void; again: () => void; busy: boolean }) {
  const router = useRouter();
  const theirs = film.genres.slice(0, 2).join(' and ').toLowerCase() || 'film';
  const reason = `${yours.length ? `You mostly watch ${yours.join(' and ')}. ` : ''}This ${theirs} is rated ${film.voteAverage.toFixed(1)} by ${Math.round(film.voteCount / 100) / 10}k people.`;
  const open = async () => {
    const id = await imdbIdFor(film.tmdbId);
    close();
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
  };
  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(160)} style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close">
        <BlurView intensity={45} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
      </Pressable>
      <View style={styles.center} pointerEvents="box-none">
        <Text style={styles.eyebrow}>SURPRISE · OUTSIDE YOUR USUAL</Text>
        <PressableScale onPress={open} haptic="tap" style={[styles.poster, shadow.card]} accessibilityRole="button" accessibilityLabel={`${film.title}, details`}>
          {film.poster ? <Image key={film.tmdbId} source={film.poster.replace('/w342/', '/w500/')} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy={imageCache} transition={250} /> : null}
        </PressableScale>
        <Text style={styles.title} numberOfLines={2}>{film.title}</Text>
        <Text style={type.footnote}>{[film.year, film.genres[0]].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.reason}>{reason}</Text>
        <View style={styles.buttons}>
          <Button title="Details" variant="primary" flex onPress={open} haptic="tap" />
          <Button title="Another" icon="dice.fill" variant="secondary" flex busy={busy} onPress={again} haptic={null} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.xl, marginTop: space.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl + 8 },
  eyebrow: { ...type.eyebrow, color: colors.accent, marginBottom: space.md },
  poster: { width: 200, aspectRatio: 2 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  title: { ...type.title2, textAlign: 'center', marginTop: space.md },
  reason: { ...type.subheadline, color: colors.textOnArt, textAlign: 'center', marginTop: space.sm },
  buttons: { flexDirection: 'row', gap: 10, marginTop: space.lg, alignSelf: 'stretch' },
});
