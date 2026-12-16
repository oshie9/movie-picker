import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, haptics } from '@/design';
import { useLog } from '@/lib/store';

export type CarouselFilm = { key: string; poster: string; imdbID?: string; tmdbId?: number };

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
const GOLD = colors.gold;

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

/**
 * Posters for the carousel: a fresh, random pick of what's popular this week (TMDB trending) plus
 * one or two from your watchlist, different every time the Party tab opens. Your own films fill in if TMDB can't be reached.
 */
function useCarouselFilms(): CarouselFilm[] {
  const { entries } = useLog();
  const [trending, setTrending] = useState<CarouselFilm[] | null>(null);

  useEffect(() => {
    if (!TMDB_KEY) return;
    let alive = true;
    // A random page of this week's trending films, so the set itself changes too, not just the order.
    const page = 1 + Math.floor(Math.random() * 3);
    fetch(`https://api.themoviedb.org/3/trending/movie/week?page=${page}&api_key=${TMDB_KEY}`)
      .then((r) => r.json())
      .then((d: { results?: { id: number; poster_path: string | null; external_ids?: unknown }[] }) => {
        if (!alive) return;
        const films = (d.results ?? []).filter((m) => m.poster_path)
          .map((m) => ({ key: `tmdb:${m.id}`, tmdbId: m.id, poster: `https://image.tmdb.org/t/p/w500${m.poster_path}` }));
        setTrending(shuffle(films).slice(0, 9));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const [fallbackOrder] = useState(() => Math.random());
  const mine = entries
    .filter((e) => e.poster)
    .map((e) => ({ key: e.imdbID, poster: e.poster as string, imdbID: e.imdbID, watchlist: e.status === 'watchlist' }));
  if (trending?.length) {
    // One or two from your watchlist, slipped in among the popular films.
    const picks = mine.filter((f) => f.watchlist)
      .map((f, i) => ({ f, k: Math.sin((i + 1) * 7919 * fallbackOrder) }))
      .sort((x, y) => x.k - y.k)
      .slice(0, 2)
      .map((x) => x.f);
    const out = trending.filter((t) => !picks.some((p) => p.key === t.key)).slice(0, 9 - picks.length);
    picks.forEach((f, i) => out.splice(Math.min(out.length, 1 + i * 4), 0, f));
    return out;
  }
  // A stable shuffle of your own films for this visit.
  return mine
    .map((f, i) => ({ f, k: Math.sin((i + 1) * 9301 * fallbackOrder) }))
    .sort((x, y) => x.k - y.k)
    .slice(0, 9)
    .map((x) => x.f);
}

/**
 * A fan of posters with the centre one standing on a ring of light, like a showroom turntable.
 * It drifts on its own; drag it sideways to spin it, tap the centre poster to open that film.
 * Everything moves on the UI thread.
 */
export function Carousel({ width, films: given }: { width: number; films?: CarouselFilm[] }) {
  const own = useCarouselFilms();
  const films = given ?? own;
  const n = films.length;
  const cardW = Math.round(Math.min(width * 0.47, 200));
  const cardH = Math.round(cardW * 1.5);
  const step = cardW * 0.56;
  const pos = useSharedValue(0);
  const start = useSharedValue(0);
  const lastTouch = useRef(0);

  useEffect(() => {
    if (films.length) Image.prefetch(films.map((f) => f.poster));
  }, [films]);

  // Turn by one every few seconds while nobody is touching it.
  useEffect(() => {
    if (n < 2) return;
    const id = setInterval(() => {
      if (Date.now() - lastTouch.current < 6000) return;
      pos.set(withSpring(Math.round(pos.value) + 1, { damping: 20, stiffness: 90 }));
    }, 4200);
    return () => clearInterval(id);
  }, [n, pos]);

  const touched = () => { lastTouch.current = Date.now(); };
  const tick = () => haptics.select();
  const open = async (index: number) => {
    const film = films[((index % n) + n) % n];
    if (!film) return;
    haptics.tap();
    const id = film.imdbID ?? (film.tmdbId ? await imdbIdOf(film.tmdbId) : null);
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
  };

  useAnimatedReaction(() => Math.round(pos.value), (now, before) => {
    if (before !== null && now !== before) scheduleOnRN(tick);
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
      const target = Math.round(pos.value - (e.velocityX / step) * 0.18);
      pos.set(withSpring(target, { damping: 19, stiffness: 120, velocity: -e.velocityX / step }));
      scheduleOnRN(touched);
    },
  });
  const tap = useTapGesture({
    onActivate: () => {
      'worklet';
      scheduleOnRN(open, Math.round(pos.value));
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const height = cardH + 70;
  return (
    <GestureHandlerRootView style={{ width, height }}>
      {/* The pedestal: rings of light under the centre poster. */}
      <View style={[StyleSheet.absoluteFill, { top: cardH - 30 }]} pointerEvents="none">
        <Svg width={width} height={90}>
          <Defs>
            <RadialGradient id="pool" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={GOLD} stopOpacity={0.45} />
              <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={width / 2} cy={30} rx={cardW * 1.35} ry={34} fill="url(#pool)" />
          <Ellipse cx={width / 2} cy={24} rx={cardW * 0.78} ry={13} fill="#120E09" stroke="rgba(232,185,106,0.55)" strokeWidth={1} />
          <Ellipse cx={width / 2} cy={30} rx={cardW * 1.02} ry={19} fill="none" stroke={GOLD} strokeWidth={2.5} strokeOpacity={0.9} />
          <Ellipse cx={width / 2} cy={32} rx={cardW * 1.5} ry={27} fill="none" stroke="rgba(232,185,106,0.22)" strokeWidth={1} />
        </Svg>
      </View>
      <GestureDetector gesture={gesture}>
        <View style={{ width, height: cardH + 10, alignItems: 'center' }}>
          {films.map((film, i) => (
            <Card key={film.key} film={film} index={i} count={n} pos={pos} cardW={cardW} cardH={cardH} step={step} />
          ))}
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

function Card({ film, index, count, pos, cardW, cardH, step }: {
  film: CarouselFilm; index: number; count: number; pos: SharedValue<number>; cardW: number; cardH: number; step: number;
}) {
  const style = useAnimatedStyle(() => {
    // Distance from the centre, wrapped so the fan loops forever.
    let d = index - pos.value;
    d = ((d % count) + count) % count;
    if (d > count / 2) d -= count;
    const a = Math.abs(d);
    return {
      zIndex: Math.round(100 - a * 10),
      opacity: interpolate(a, [0, 2.2, 3], [1, 0.85, 0], 'clamp'),
      transform: [
        { perspective: 900 },
        { translateX: d * step * interpolate(a, [0, 1, 3], [1, 1, 0.82], 'clamp') },
        { translateY: interpolate(a, [0, 1, 3], [0, cardH * 0.08, cardH * 0.14], 'clamp') },
        { rotateY: `${interpolate(d, [-2, -1, 0, 1, 2], [34, 20, 0, -20, -34], 'clamp')}deg` },
        { scale: interpolate(a, [0, 1, 2, 3], [1, 0.8, 0.68, 0.6], 'clamp') },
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
    return { opacity: interpolate(Math.abs(d), [0, 1, 3], [0, 0.35, 0.7], 'clamp') };
  });

  return (
    <Animated.View style={[styles.card, { width: cardW, height: cardH }, style]}>
      <Animated.View style={[styles.glow, { width: cardW, height: cardH }, rim]} />
      <View style={[styles.face, { width: cardW, height: cardH }]}>
        <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" recyclingKey={film.key} transition={0} />
        <LinearGradient colors={['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)']} locations={[0, 0.3]} style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, shade]} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.rim, rim]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', top: 0 },
  glow: {
    position: 'absolute', borderRadius: 18, backgroundColor: '#111',
    shadowColor: colors.warmLight, shadowOpacity: 0.8, shadowRadius: 22, shadowOffset: { width: 0, height: 0 },
  },
  face: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#161616' },
  rim: { borderRadius: 18, borderWidth: 1.3, borderColor: colors.rim },
});
