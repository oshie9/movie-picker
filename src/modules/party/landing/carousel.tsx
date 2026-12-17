import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  FadeIn, interpolate, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, haptics, imageCache, prefetchImages, RatingsRow, size, Skeleton, type, WatchedMark } from '@/design';
import { useLog } from '@/lib/store';

import { MoodPills, moodsFor, runtimeText, useFilmFacts } from '../film-facts';
import { GENRES } from '../local/deck';

export type CarouselFilm = {
  key: string;
  poster: string;
  imdbID?: string;
  tmdbId?: number;
  title?: string;
  year?: string | null;
  genres?: string[];
  overview?: string | null;
  /** Small line above the title, e.g. "Everyone said yes". */
  note?: string | null;
};

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
/** The Party tab's background, which the ambient light fades into. */
const ROOM = '#050505';
const GENRE_NAME = new Map(GENRES.map((g) => [g.id, g.name]));
/** Critically damped: the carousel glides to a stop with no wobble, like Apple TV's shelves. */
const GLIDE = { damping: 26, stiffness: 170, mass: 1 };

const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

async function imdbIdOf(tmdbId: number): Promise<string | null> {
  if (!TMDB_KEY) return null;
  try {
    const res = await fetch(`https://api.themoviedb.org/3/movie/${tmdbId}/external_ids?api_key=${TMDB_KEY}`);
    return ((await res.json()) as { imdb_id?: string | null }).imdb_id ?? null;
  } catch {
    return null;
  }
}

type TmdbMovie = {
  id: number; poster_path: string | null; title?: string; release_date?: string; overview?: string; genre_ids?: number[];
  adult?: boolean;
};
const POOL = 36;
/** Height of the details block under the poster. */
const DETAILS_H = 172;

async function tmdbList(path: string, page: number): Promise<TmdbMovie[]> {
  try {
    const res = await fetch(`https://api.themoviedb.org/3${path}?page=${page}&api_key=${TMDB_KEY}`);
    return res.ok ? (((await res.json()) as { results?: TmdbMovie[] }).results ?? []) : [];
  } catch {
    return [];
  }
}

/**
 * Posters for the carousel: a fresh random set of several dozen films every time the Party tab
 * opens, enough to scrub through and find something on your own. Mostly what's popular now
 * (random pages of this week's trending and popular), some all-time greats, and one or two
 * from your watchlist. Your own films fill in if TMDB can't be reached.
 */
function useCarouselFilms(): { films: CarouselFilm[]; loading: boolean } {
  const { entries } = useLog();
  const [pool, setPool] = useState<CarouselFilm[] | null>(null);
  const [failed, setFailed] = useState(!TMDB_KEY);

  useEffect(() => {
    if (!TMDB_KEY) return;
    let alive = true;
    const pick = (max: number) => 1 + Math.floor(Math.random() * max);
    Promise.all([
      tmdbList('/trending/movie/week', pick(3)),
      tmdbList('/trending/movie/week', 3 + pick(3)),
      tmdbList('/movie/popular', pick(8)),
      tmdbList('/movie/top_rated', pick(15)),
    ]).then((lists) => {
      if (!alive) return;
      const seen = new Set<number>();
      const films: CarouselFilm[] = [];
      for (const m of lists.flat()) {
        if (!m.poster_path || m.adult || seen.has(m.id)) continue;
        seen.add(m.id);
        films.push({
          key: `tmdb:${m.id}`, tmdbId: m.id, poster: `https://image.tmdb.org/t/p/w500${m.poster_path}`,
          title: m.title, year: m.release_date?.slice(0, 4) ?? null, overview: m.overview || null,
          genres: (m.genre_ids ?? []).map((g) => GENRE_NAME.get(g)).filter((g): g is string => !!g),
        });
      }
      if (!films.length) setFailed(true);
      setPool(shuffle(films).slice(0, POOL));
    });
    return () => { alive = false; };
  }, []);

  const [fallbackOrder] = useState(() => Math.random());
  const mine = entries
    .filter((e) => e.poster)
    .map((e) => ({
      key: e.imdbID, poster: e.poster as string, imdbID: e.imdbID, watchlist: e.status === 'watchlist',
      title: e.title, year: e.year, genres: e.genres,
    }));
  if (pool?.length) {
    // One or two from your watchlist, slipped in among the popular films.
    const picks = mine.filter((f) => f.watchlist)
      .map((f, i) => ({ f, k: Math.sin((i + 1) * 7919 * fallbackOrder) }))
      .sort((x, y) => x.k - y.k)
      .slice(0, 2)
      .map((x) => x.f);
    const out = pool.filter((t) => !picks.some((p) => p.key === t.key)).slice(0, POOL - picks.length);
    picks.forEach((f, i) => out.splice(Math.min(out.length, 1 + i * 6), 0, f));
    return { films: out, loading: false };
  }
  // Still fetching: show the placeholder rather than flashing your own films first.
  if (!failed) return { films: [], loading: true };
  // Offline: a shuffle of your own films for this visit.
  const own = mine
    .map((f, i) => ({ f, k: Math.sin((i + 1) * 9301 * fallbackOrder) }))
    .sort((x, y) => x.k - y.k)
    .slice(0, POOL)
    .map((x) => x.f);
  return { films: own, loading: false };
}

/**
 * Apple TV-style shelf: one large poster in the middle with its neighbours peeking in at the sides,
 * tilting away as they slide. The light behind it is the centred poster itself, blurred, and the
 * quiet details under it (title, length, ratings, a two-line summary, mood) follow the poster.
 * It drifts on its own; drag to glide through, tap a side poster to bring it in, tap the centre to open it.
 * The centred poster stays sharp; the others blur, dim and melt into the room continuously with
 * distance. The falloff lives inside each poster (no overlay bands across the shelf), so there are
 * never seams between the centre and its neighbours. Every frame of motion runs on the UI thread.
 */
export function Carousel({ width, height: maxHeight, films: given, index, onCentre, onOpen, autoPlay = true, room = ROOM }: {
  width: number;
  /** Fit the posters and details into this height. */
  height?: number;
  films?: CarouselFilm[];
  /** Glide to this film (e.g. "Decide for Us" spinning through). */
  index?: number;
  /** Called when a new film settles in the centre. */
  onCentre?: (index: number) => void;
  /** Tap on the centre poster. Defaults to opening the film page. */
  onOpen?: (index: number) => void;
  /** Drift on by itself every few seconds. */
  autoPlay?: boolean;
  /** Page colour the light fades into. */
  room?: string;
}) {
  const own = useCarouselFilms();
  const films = given ?? own.films;
  const n = films.length;
  const fitH = maxHeight ? maxHeight - DETAILS_H - 24 : Infinity;
  const cardW = Math.round(Math.max(120, Math.min(width * 0.68, 300, fitH / 1.5)));
  const cardH = Math.round(cardW * 1.5);
  const step = cardW * 0.92 + 14;
  const pos = useSharedValue(0);
  const start = useSharedValue(0);
  const lastTouch = useRef(0);
  const [centre, setCentre] = useState(0);

  // Load the posters around the centre before they slide in.
  const near = films.length ? [-2, -1, 0, 1, 2, 3, 4].map((o) => films[(((centre + o) % n) + n) % n]?.poster).filter(Boolean).join('|') : '';
  useEffect(() => {
    if (near) prefetchImages(near.split('|'));
  }, [near]);

  // Glide on by one every few seconds while nobody is touching it.
  useEffect(() => {
    if (n < 2 || !autoPlay) return;
    const id = setInterval(() => {
      if (Date.now() - lastTouch.current < 6000) return;
      pos.set(withSpring(Math.round(pos.value) + 1, GLIDE));
    }, 5200);
    return () => clearInterval(id);
  }, [n, pos, autoPlay]);

  // Driven from outside: glide the short way round to the asked-for film.
  useEffect(() => {
    if (index == null || n < 1) return;
    const now = Math.round(pos.value);
    let delta = (((index - now) % n) + n) % n;
    if (delta > n / 2) delta -= n;
    if (delta) pos.set(withSpring(now + delta, GLIDE));
  }, [index, n, pos]);

  const touched = () => { lastTouch.current = Date.now(); };
  const wrap = (i: number) => (n ? ((i % n) + n) % n : 0);
  const settle = (i: number) => {
    haptics.select();
    setCentre(i);
    onCentre?.(wrap(i));
  };
  const open = async (i: number) => {
    if (onOpen) {
      haptics.tap();
      onOpen(wrap(i));
      return;
    }
    const film = films[wrap(i)];
    if (!film) return;
    haptics.tap();
    const id = film.imdbID ?? (film.tmdbId ? await imdbIdOf(film.tmdbId) : null);
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
  };

  useAnimatedReaction(() => Math.round(pos.value), (now, before) => {
    if (before !== null && now !== before) scheduleOnRN(settle, now);
  });

  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-14, 14],
    onBegin: () => {
      'worklet';
      start.set(pos.value);
      scheduleOnRN(touched);
    },
    onUpdate: (e) => {
      'worklet';
      pos.set(start.value - e.translationX / step);
    },
    onDeactivate: (e) => {
      'worklet';
      // A flick carries on a little, then the nearest poster glides into the centre.
      const target = Math.round(pos.value - (e.velocityX / step) * 0.16);
      pos.set(withSpring(target, { ...GLIDE, velocity: -e.velocityX / step }));
      scheduleOnRN(touched);
    },
  });
  const tap = useTapGesture({
    onActivate: (e) => {
      'worklet';
      const off = e.x - width / 2;
      if (Math.abs(off) <= cardW / 2) {
        scheduleOnRN(open, Math.round(pos.value));
      } else {
        pos.set(withSpring(Math.round(pos.value) + (off > 0 ? 1 : -1), GLIDE));
        scheduleOnRN(touched);
      }
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const film = films[wrap(centre)];
  if (!n) return <Placeholder width={width} cardW={cardW} cardH={cardH} loading={!given && own.loading} />;
  return (
    <View style={{ width }}>
      {/* The room light: the centred poster, blurred, fading into the next one. */}
      {film ? (
        <View pointerEvents="none" style={[styles.ambient, { width, top: -cardH * 0.35, height: cardH * 1.7 }]}>
          <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={60} transition={700} />
          <LinearGradient
            colors={[room, `${room}00`, `${room}00`, room]}
            locations={[0, 0.3, 0.6, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : null}
      <GestureHandlerRootView style={{ width, height: cardH + 24 }}>
        <GestureDetector gesture={gesture}>
          <View style={{ width, height: cardH + 24, alignItems: 'center', paddingTop: 8 }}>
            {films.map((f, i) => {
              // Only the posters near the centre are mounted, so dozens of films stay smooth.
              let d = (((i - centre) % n) + n) % n;
              if (d > n / 2) d -= n;
              return Math.abs(d) <= 3
                ? <Card key={f.key} film={f} index={i} count={n} pos={pos} cardW={cardW} cardH={cardH} step={step} />
                : null;
            })}
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
      {film ? <Details film={film} onOpen={() => open(centre)} /> : <View style={styles.details} />}
    </View>
  );
}

/** Before the films arrive (a soft breathing poster), or when there are none to show (offline, empty log). */
function Placeholder({ width, cardW, cardH, loading }: { width: number; cardW: number; cardH: number; loading: boolean }) {
  return (
    <View style={{ width, alignItems: 'center' }}>
      {loading ? <Skeleton width={cardW} height={cardH} radius={20} style={{ marginTop: 8 }} />
        : <View style={[styles.skeleton, { width: cardW, height: cardH, marginTop: 8 }]} />}
      <View style={styles.details}>
        {loading ? (
          <>
            <Skeleton width={cardW * 0.7} height={20} radius={7} />
            <Skeleton width={cardW * 0.45} height={14} radius={7} />
          </>
        ) : (
          <>
            <Text style={styles.title}>No films to show</Text>
            <Text style={styles.summary}>Check your connection. You can still start a party.</Text>
          </>
        )}
      </View>
    </View>
  );
}

/** The quiet line-up under the centred poster. Fades in fresh for each film. */
function Details({ film, onOpen }: { film: CarouselFilm; onOpen: () => void }) {
  const facts = useFilmFacts({ imdbID: film.imdbID, tmdbId: film.tmdbId });
  const title = film.title ?? facts?.title ?? null;
  const genres = facts?.genres.length ? facts.genres : film.genres ?? [];
  const year = facts?.year ?? film.year ?? null;
  const meta = [year, runtimeText(facts?.runtimeMinutes), genres[0]].filter(Boolean).join('  ·  ');
  const summary = facts?.summary ?? film.overview ?? null;
  const moods = moodsFor(genres, facts?.runtimeMinutes, facts?.imdbRating);
  return (
    <Pressable onPress={onOpen} style={{ zIndex: 1 }} accessibilityRole="button" accessibilityLabel={title ? `Open ${title}` : 'Open film'}>
      <Animated.View key={film.key} entering={FadeIn.duration(320)} style={styles.details}>
        {film.note ? <Text style={styles.note} numberOfLines={1}>{film.note.toUpperCase()}</Text> : null}
        {title ? <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{title}</Text> : null}
        {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
        <View style={styles.ratings}>
          <RatingsRow imdb={facts?.imdbRating} rottenTomatoes={facts?.rottenTomatoes} size="small" />
        </View>
        {summary ? <Text style={styles.summary} numberOfLines={2}>{summary}</Text> : null}
        <MoodPills moods={moods} />
      </Animated.View>
    </Pressable>
  );
}

/** An eased (not linear) fade from the room to clear, so there is no visible band where it ends. */
const MELT = [ROOM, 'rgba(5,5,5,0.82)', 'rgba(5,5,5,0.5)', 'rgba(5,5,5,0.2)', 'rgba(5,5,5,0.05)', 'rgba(5,5,5,0)'] as const;
const MELT_AT = [0, 0.14, 0.34, 0.56, 0.76, 0.95] as const;

function Card({ film, index, count, pos, cardW, cardH, step }: {
  film: CarouselFilm; index: number; count: number; pos: SharedValue<number>; cardW: number; cardH: number; step: number;
}) {
  const style = useAnimatedStyle(() => {
    // Distance from the centre, wrapped so the shelf loops forever.
    let d = index - pos.value;
    d = ((d % count) + count) % count;
    if (d > count / 2) d -= count;
    const a = Math.abs(d);
    return {
      zIndex: Math.round(100 - a * 10),
      opacity: interpolate(a, [0, 1.2, 2.3], [1, 1, 0], 'clamp'),
      transform: [
        { perspective: 1000 },
        { translateX: d * step },
        { rotateY: `${interpolate(d, [-1.5, -1, 0, 1, 1.5], [14, 10, 0, -10, -14], 'clamp')}deg` },
        { scale: interpolate(a, [0, 1, 2], [1, 0.84, 0.74], 'clamp') },
      ],
    };
  });
  const rim = useAnimatedStyle(() => {
    let d = index - pos.value;
    d = ((d % count) + count) % count;
    if (d > count / 2) d -= count;
    return { opacity: interpolate(Math.abs(d), [0, 0.6], [1, 0], 'clamp') };
  });
  const shade = useAnimatedStyle(() => {
    let d = index - pos.value;
    d = ((d % count) + count) % count;
    if (d > count / 2) d -= count;
    return { opacity: interpolate(Math.abs(d), [0, 1, 2], [0, 0.34, 0.62], 'clamp') };
  });
  // Focus by distance: the centre is sharp, neighbours go soft, the far ones softer still.
  // Two pre-blurred copies cross-fade on the UI thread (opacity only), so it holds 120Hz.
  const softBlur = useAnimatedStyle(() => {
    let d = index - pos.value;
    d = ((d % count) + count) % count;
    if (d > count / 2) d -= count;
    return { opacity: interpolate(Math.abs(d), [0, 1], [0, 1], 'clamp') };
  });
  const deepBlur = useAnimatedStyle(() => {
    let d = index - pos.value;
    d = ((d % count) + count) % count;
    if (d > count / 2) d -= count;
    return { opacity: interpolate(Math.abs(d), [0.9, 2], [0, 1], 'clamp') };
  });
  // The outer side of a side poster melts into the room: a wide, eased fade inside the poster
  // itself, stronger the further out it sits. Left-hand posters fade on their left, right-hand on their right.
  const melt = (side: -1 | 1) => {
    'worklet';
    let d = index - pos.value;
    d = ((d % count) + count) % count;
    if (d > count / 2) d -= count;
    return { opacity: interpolate(d * side, [0.2, 1, 2], [0, 0.45, 0.85], 'clamp') };
  };
  const meltLeft = useAnimatedStyle(() => melt(-1));
  const meltRight = useAnimatedStyle(() => melt(1));
  // Blurred copies don't need full resolution: a small poster blurs faster and looks the same.
  const small = film.poster.replace('/t/p/w500/', '/t/p/w185/');

  return (
    <Animated.View style={[styles.card, { width: cardW, height: cardH, top: 8 }, style]}>
      <Animated.View style={[styles.glow, { left: cardW * 0.08, width: cardW * 0.84, height: cardH }, rim]} />
      <View style={[styles.face, { width: cardW, height: cardH }]}>
        <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={film.key} transition={0} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, softBlur]}>
          <Image cachePolicy={imageCache} source={small} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={6} transition={0} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, deepBlur]}>
          <Image cachePolicy={imageCache} source={small} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={16} transition={0} />
        </Animated.View>
        <LinearGradient colors={['rgba(255,255,255,0.1)', 'rgba(255,255,255,0)']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, shade]} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, meltLeft]}>
          <LinearGradient colors={MELT} locations={MELT_AT} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, meltRight]}>
          <LinearGradient colors={MELT} locations={MELT_AT} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <WatchedMark imdbID={film.imdbID} title={film.title} year={film.year} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.rim, rim]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ambient: { position: 'absolute', left: 0, opacity: 0.55 },
  card: { position: 'absolute' },
  glow: {
    position: 'absolute', borderRadius: 20, backgroundColor: '#111',
    shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 30, shadowOffset: { width: 0, height: 22 },
  },
  face: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#161616' },
  rim: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: 'rgba(255,255,255,0.22)' },
  details: { height: DETAILS_H, alignItems: 'center', paddingHorizontal: size.gutter + 8, paddingTop: 12, gap: 6, zIndex: 1 },
  note: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2, color: colors.gold },
  title: { ...type.title2, fontWeight: '700', color: colors.text, textAlign: 'center' },
  meta: { ...type.subheadline, color: colors.textSecondary },
  ratings: { minHeight: 20, justifyContent: 'center' },
  skeleton: { borderRadius: 20, backgroundColor: colors.surface, opacity: 0.5 },
  summary: { ...type.footnote, color: colors.textSecondary, textAlign: 'center', lineHeight: 18 },
});
