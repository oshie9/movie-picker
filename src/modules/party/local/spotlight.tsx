import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import {
  AmbientGlow, Button, colors, easeOut, FocusPull, GlassSurface, haptics, IconButton, imageCache, radius, shadow, space, spring,
  TiltCard, type, WatchedMark,
} from '@/design';
import { getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import { tmdb, TMDB_IMG, useFilmExtras } from '@/modules/film-core';
import { TitleArt } from '@/modules/home';
import { openAddToList } from '@/modules/lists';

import { WhereToWatch } from '../details-sheet';
import { runtimeText, useFilmFacts } from '../film-facts';
import { leavePartyPage } from '../leave';
import { imdbIdFor } from './deck';
import { Reveal, type Winner } from './reveal';

// The beats, in ms after the screen appears. Each one starts before the last has fully settled, so
// nothing waits and nothing jumps.
const T = { poster: 80, lock: 960, title: 1080, meta: 1500, table: 1820, names: 2260, actions: 2100 };
// Soft ticks while the lens hunts for focus, closer together as it nears.
const TICKS = [180, 400, 580, 720, 830, 900];
const TITLE_H = 76;
const AVATAR = 40;
const LOGLINE_H = 40;
const LINK_H = 34;
/** The compact action row at the bottom (one standard button high). */
const ACTIONS_H = 50;

/**
 * "The Spotlight": the Party winner, presented like Apple TV and Wallet. The film's backdrop fills
 * the room, blurred and dark, lit by its poster's own colours breathing slowly. The poster arrives
 * small and out of focus, then the focus pulls sharp with a bloom of light and one firm tap. Its
 * title writes in, the quiet facts fade up, then Tonight's Table (who picked it) and what to do
 * next. Touch the poster and it leans under your finger with a glass shine; tap it for the film page.
 * Replaces the old pedestal reveal (`reveal.tsx`, kept, no longer routed).
 */
export function Spotlight({ winner }: { winner: Winner }) {
  const { film } = winner;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const log = useLog();
  const facts = useFilmFacts({ imdbID: film.imdbID, tmdbId: film.tmdbId });
  const [imdbID, setImdbID] = useState<string | null>(film.imdbID ?? null);
  const extras = useFilmExtras(imdbID ?? '');
  const backdrop = useBackdrop(film.backdrop ?? null, film.tmdbId ?? extras?.tmdbId ?? null);
  const [watchOpen, setWatchOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (film.imdbID) return;
    let alive = true;
    imdbIdFor(film).then((id) => { if (alive && id) setImdbID(id); });
    return () => { alive = false; };
  }, [film]);

  // Who was at the table, and who picked this one.
  const everyone = winner.everyone?.length ? winner.everyone : winner.fans ?? [];
  const picked = winner.picks?.length === everyone.length ? winner.picks : everyone.map(() => true);
  const pickers = everyone.filter((_, i) => picked[i]);
  const unanimous = everyone.length > 1 && pickers.length === everyone.length;
  const pickedLine = unanimous ? 'Everyone agreed' : pickers.length ? `Picked by ${joinNames(pickers)}` : null;

  // The quiet line: year · runtime · rating · IMDb score, then a one-line logline.
  const rated = facts?.rated && !/^(N\/A|Not Rated|Unrated)$/i.test(facts.rated) ? facts.rated : null;
  const score = facts?.imdbRating && facts.imdbRating !== 'N/A' ? `★ ${facts.imdbRating}` : null;
  const meta = [film.year, runtimeText(film.runtimeMinutes ?? facts?.runtimeMinutes), rated, score].filter(Boolean).join('  ·  ');
  const logline = (facts?.summary && facts.summary !== 'N/A' ? facts.summary : null) ?? film.overview ?? null;

  // Motion, all on the UI thread.
  const arrive = useSharedValue(0);
  const focus = useSharedValue(0);
  const bloom = useSharedValue(0);
  const lit = useSharedValue(0);
  const room = useSharedValue(0);
  const write = useSharedValue(0);
  const metaIn = useSharedValue(0);
  const namesIn = useSharedValue(0);
  const actionsIn = useSharedValue(0);
  const seatValues = useSeatValues(everyone.length);
  const [ready, setReady] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const at = (ms: number, fn: () => void) => { timers.current.push(setTimeout(fn, ms)); };
    if (reduced) {
      // Reduce Motion: everything simply fades in, already in focus.
      const fade = (v: SharedValue<number>, delay: number) => v.set(withDelay(delay, withTiming(1, { duration: 350, easing: easeOut })));
      focus.set(1);
      write.set(1);
      [room, arrive, lit].forEach((v) => fade(v, 0));
      [metaIn, namesIn, actionsIn].forEach((v, i) => fade(v, 150 + i * 80));
      seatValues.forEach((v) => fade(v, 200));
      at(200, haptics.success);
      at(400, () => setReady(true));
    } else {
      room.set(withTiming(1, { duration: 1100, easing: easeOut }));
      arrive.set(withDelay(T.poster, withSpring(1, spring.weighty)));
      focus.set(withDelay(T.poster, withTiming(1, { duration: T.lock - T.poster, easing: Easing.bezier(0.25, 0.1, 0.25, 1) })));
      TICKS.forEach((ms) => at(ms, haptics.tap));
      at(T.lock, haptics.commit);
      bloom.set(withDelay(T.lock, withSequence(
        withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 900, easing: easeOut }),
      )));
      lit.set(withDelay(T.lock, withTiming(1, { duration: 1200, easing: easeOut })));
      write.set(withDelay(T.title, withTiming(1, { duration: 950, easing: Easing.bezier(0.33, 0, 0.15, 1) })));
      metaIn.set(withDelay(T.meta, withTiming(1, { duration: 650, easing: easeOut })));
      seatValues.forEach((v, i) => v.set(withDelay(T.table + i * 90, withSpring(1, spring.calm))));
      everyone.forEach((_, i) => { if (picked[i]) at(T.table + i * 90 + 60, haptics.select); });
      namesIn.set(withDelay(T.names, withTiming(1, { duration: 600, easing: easeOut })));
      actionsIn.set(withDelay(T.actions, withSpring(1, spring.calm)));
      at(T.actions, () => setReady(true));
    }
    const pending = timers.current;
    return () => { pending.forEach(clearTimeout); };
    // The reveal plays once, when the screen appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openDetails = async () => {
    const id = imdbID ?? (await imdbIdFor(film));
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
    else Alert.alert('Details Unavailable', 'This film’s details couldn’t be found.');
  };
  const watchTonight = () => {
    if (imdbID) setWatchOpen(true);
    else Linking.openURL(`https://www.justwatch.com/search?q=${encodeURIComponent(film.title)}`).catch(() => {});
  };
  const addToList = () => openAddToList([{
    imdbID, tmdbId: film.tmdbId ?? null, title: film.title, year: film.year ?? '', poster: film.poster, backdrop: film.backdrop ?? backdrop, genres: film.genres,
  }]);
  // Log It Later: keeps the film on the watchlist, so it's waiting in Movies to be logged after tonight.
  const saved = imdbID ? log.get(imdbID) : undefined;
  const logLater = async () => {
    if (!imdbID || saved || saving) return;
    setSaving(true);
    try {
      const details = await getFilm(imdbID);
      log.update(details, { status: 'watchlist' });
      haptics.success();
    } catch {
      Alert.alert('Couldn’t Save', 'Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  // Layout: the poster and its facts sit as one group, centred in the room between the top bar and
  // the compact action row. The poster takes what's left once the facts have their room.
  const bottomPad = Math.max(insets.bottom, space.lg) + space.sm;
  const top = insets.top + 52;
  const table = everyone.length ? space.lg + AVATAR + space.sm + 18 : 0;
  const info = 22 + TITLE_H + 26 + space.sm + LOGLINE_H + table + space.md + LINK_H;
  const reserved = top + info + space.xl + ACTIONS_H + bottomPad + space.lg;
  const posterH = Math.round(Math.max(220, Math.min(width * 0.6 * 1.5, height - reserved)));
  const posterW = Math.round(posterH / 1.5);
  const titleW = Math.min(width - 64, 300);

  const roomStyle = useAnimatedStyle(() => ({ opacity: room.get() }));
  const posterStyle = useAnimatedStyle(() => ({
    opacity: interpolate(arrive.get(), [0, 0.35], [0, 1], 'clamp'),
    transform: [
      { translateY: interpolate(arrive.get(), [0, 1], [18, 0]) },
      { scale: interpolate(arrive.get(), [0, 1], [0.72, 1]) },
    ],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.15 + 0.85 * lit.get() + 0.6 * bloom.get() }));
  const writeStyle = useAnimatedStyle(() => ({ width: titleW * write.get(), opacity: interpolate(write.get(), [0, 0.2], [0, 1], 'clamp') }));
  // Runs on the UI thread inside useAnimatedStyle, so it must be a worklet (calling a plain JS
  // function there crashes the app).
  const rise = (v: SharedValue<number>, by: number) => {
    'worklet';
    return {
      opacity: v.get(),
      transform: [{ translateY: (1 - v.get()) * by }],
    };
  };
  const metaStyle = useAnimatedStyle(() => rise(metaIn, 8));
  const spotStyle = useAnimatedStyle(() => ({ opacity: 0.2 + 0.8 * lit.get() }));
  const namesStyle = useAnimatedStyle(() => rise(namesIn, 6));
  const actionsStyle = useAnimatedStyle(() => rise(actionsIn, 22));

  return (
    <View style={styles.screen}>
      {/* The room: the film's backdrop, blurred far out, under a dark scrim, lit by the poster. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, roomStyle]}>
        {backdrop ? (
          <Image cachePolicy={imageCache} source={backdrop} style={[StyleSheet.absoluteFill, styles.backdrop]} contentFit="cover" blurRadius={36} transition={400} />
        ) : null}
        <AmbientGlow image={film.poster} strength={0.42} breathe />
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', colors.backgroundDeep]}
          locations={[0, 0.3, 0.72, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>

      <View style={{ flex: 1, paddingTop: top, paddingBottom: space.lg, alignItems: 'center', justifyContent: 'center' }}>
        {/* A soft spotlight from above, pooling on the poster. */}
        <Animated.View pointerEvents="none" style={[styles.spot, { width, top: 0 }, spotStyle]}>
          <Beam width={width} height={top + posterH * 0.9} />
        </Animated.View>

        {/* The poster. Tap it for the film page. */}
        <Animated.View style={[{ width: posterW, height: posterH }, posterStyle]}>
          {/* The glow tilts with the poster (inside TiltCard): a flat layer behind it showed as a black box on lean. */}
          <TiltCard width={posterW} height={posterH} enabled={ready} onPress={openDetails} accessibilityLabel={`${film.title}, film details`}
            behind={<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glow, glowStyle]} />}>
            <View style={styles.posterFill} />
            <FocusPull source={film.poster} focus={focus} bloom={bloom} />
            <WatchedMark imdbID={imdbID} title={film.title} year={film.year} size={24} />
          </TiltCard>
        </Animated.View>

        {/* The title writes in, left to right. */}
        <View style={[styles.titleBox, { width: titleW }]}>
          <Animated.View style={[styles.titleClip, writeStyle]}>
            <View style={[styles.titleInner, { width: titleW }]}>
              <TitleArt title={film.title} imdbID={imdbID ?? undefined} tmdbId={film.tmdbId ?? undefined} maxWidth={titleW} maxHeight={TITLE_H - 8} />
            </View>
          </Animated.View>
        </View>
        <Animated.View style={[styles.facts, metaStyle]}>
          {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : <View style={styles.metaSpace} />}
          <Text style={styles.logline} numberOfLines={2}>{logline ?? ' '}</Text>
        </Animated.View>

        {/* Tonight's Table (only when there was one). */}
        {everyone.length ? (
          <View style={styles.table} accessible accessibilityLabel={`Tonight’s Table. ${pickedLine ?? ''}`}>
            <View style={styles.seats}>
              {everyone.slice(0, 8).map((name, i) => (
                <Seat key={`${name}-${i}`} name={name} picked={!!picked[i]} value={seatValues[i]} />
              ))}
            </View>
            {pickedLine ? <Animated.Text style={[styles.picked, namesStyle]} numberOfLines={1}>{pickedLine}</Animated.Text> : null}
          </View>
        ) : null}

        {/* The quiet way into the film page. */}
        <Animated.View style={metaStyle}>
          <Pressable onPress={() => { haptics.tap(); openDetails(); }} hitSlop={10} accessibilityRole="link"
            style={({ pressed }) => [styles.link, pressed && { opacity: 0.55 }]}>
            <Text style={styles.linkText}>View Film</Text>
            <Text style={styles.linkChevron}>›</Text>
          </Pressable>
        </Animated.View>
      </View>

      {/* What to do next: one compact row. */}
      <Animated.View style={[styles.actions, { paddingBottom: bottomPad }, actionsStyle]}>
        <Button title="Where to Watch" variant="primary" haptic="commit" flex onPress={watchTonight} />
        <Button title="Add to List" icon="plus" variant="glass" flex onPress={addToList} />
      </Animated.View>

      <IconButton icon="chevron.left" onPress={leavePartyPage} accessibilityLabel="Done" haptic="tap"
        style={[styles.back, { top: insets.top + 6 }]} />
      {/* Log It Later, tucked top-right: saves the film to the watchlist so it's waiting to be logged. */}
      <Animated.View style={[styles.later, { top: insets.top + 6 }, actionsStyle]}>
        <IconButton icon={saved ? 'checkmark' : 'clock'} onPress={logLater} disabled={!imdbID || !!saved || saving}
          accessibilityLabel={saved ? 'Saved to your watchlist' : 'Log it later: save to your watchlist'} />
      </Animated.View>

      <Modal visible={watchOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setWatchOpen(false)}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={{ paddingTop: space.md, paddingBottom: insets.bottom + 40 }}>
            {imdbID ? <WhereToWatch imdbID={imdbID} title={film.title} /> : null}
          </ScrollView>
          <IconButton icon="xmark" onPress={() => setWatchOpen(false)} accessibilityLabel="Close" size={30} haptic="tap" style={styles.sheetClose} />
        </View>
      </Modal>
    </View>
  );
}

/**
 * The Spotlight with a safety net: if anything in it throws, the old pedestal reveal shows instead,
 * so locking in a film never ends in a crash.
 */
export function SafeSpotlight({ winner }: { winner: Winner }) {
  return <Fallback fallback={<Reveal winner={winner} />}><Spotlight winner={winner} /></Fallback>;
}

class Fallback extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error('[party] Spotlight failed, showing the classic reveal', error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The soft overhead light: a warm cone that pools behind the poster and fades to nothing. */
function Beam({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height}>
      <Defs>
        <RadialGradient id="spot" cx="50%" cy="100%" rx="46%" ry="100%">
          <Stop offset="0" stopColor="#FFE9C2" stopOpacity={0.22} />
          <Stop offset="0.45" stopColor="#FFE9C2" stopOpacity={0.08} />
          <Stop offset="1" stopColor="#FFE9C2" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={width / 2} cy={height} rx={width * 0.46} ry={height} fill="url(#spot)" />
    </Svg>
  );
}

/** One person at the table: a glass bubble with their initial. Pickers get a soft warm ring. */
function Seat({ name, picked, value }: { name: string; picked: boolean; value: SharedValue<number> | undefined }) {
  const style = useAnimatedStyle(() => {
    const v = value ? value.get() : 1;
    return {
      opacity: v * (picked ? 1 : 0.38),
      transform: [{ scale: 0.6 + 0.4 * v }],
    };
  });
  return (
    <Animated.View style={[styles.seat, picked && styles.seatPicked, style]}>
      <GlassSurface style={[StyleSheet.absoluteFill, styles.round]} edge={!picked} />
      <Text style={styles.initial}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </Animated.View>
  );
}

/** One shared value per seat, made once. */
function useSeatValues(n: number) {
  // Hooks can't run in a loop, so a fixed block of 8 (the most seats shown) is made up front.
  const a = useSharedValue(0); const b = useSharedValue(0); const c = useSharedValue(0); const d = useSharedValue(0);
  const e = useSharedValue(0); const f = useSharedValue(0); const g = useSharedValue(0); const h = useSharedValue(0);
  return [a, b, c, d, e, f, g, h].slice(0, Math.min(n, 8));
}

/** "Alex", "Alex and Sam", "Alex, Sam and Mathieu". */
function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The film's wide backdrop from TMDB, when the deck didn't already carry one. */
function useBackdrop(known: string | null, tmdbId: number | null) {
  const [found, setFound] = useState<{ id: number; url: string | null } | null>(null);
  useEffect(() => {
    if (known || !tmdbId) return;
    let alive = true;
    tmdb<{ backdrop_path?: string | null }>(`/movie/${tmdbId}`).then((m) => {
      if (alive) setFound({ id: tmdbId, url: m?.backdrop_path ? `${TMDB_IMG}/w780${m.backdrop_path}` : null });
    });
    return () => { alive = false; };
  }, [known, tmdbId]);
  return known ?? (found && found.id === tmdbId ? found.url : null);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.backgroundDeep },
  backdrop: { opacity: 0.55, transform: [{ scale: 1.15 }] },
  glow: { borderRadius: radius.poster, backgroundColor: colors.backgroundDeep, ...shadow.glow(colors.warmLight, 0.45) },
  posterFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.surface },
  titleBox: { height: TITLE_H, marginTop: 22, alignItems: 'flex-start', justifyContent: 'center' },
  titleClip: { height: TITLE_H, overflow: 'hidden' },
  titleInner: { height: TITLE_H, alignItems: 'center', justifyContent: 'center' },
  facts: { alignItems: 'center', paddingHorizontal: space.xxl },
  meta: { ...type.subheadline, color: colors.metaOnArt, marginTop: 6, fontVariant: ['tabular-nums'] },
  metaSpace: { height: 26 },
  logline: { ...type.footnote, color: colors.textOnArt, textAlign: 'center', marginTop: space.sm, minHeight: LOGLINE_H, lineHeight: 19 },
  table: { alignItems: 'center', marginTop: space.lg, gap: space.sm },
  spot: { position: 'absolute', left: 0 },
  link: { height: LINK_H, marginTop: space.md, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md },
  linkText: { ...type.subheadline, fontWeight: '600', color: colors.text },
  linkChevron: { fontSize: 20, lineHeight: 22, color: colors.textSecondary, marginTop: -1 },
  seats: { flexDirection: 'row', gap: space.sm },
  seat: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: AVATAR / 2 },
  seatPicked: { borderWidth: 1.5, borderColor: colors.rim, ...shadow.glow(colors.warmLight, 0.55), shadowRadius: 12 },
  initial: { ...type.headline },
  picked: { ...type.footnote, color: colors.textOnArt },
  actions: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, gap: space.sm },
  back: { position: 'absolute', left: 16 },
  later: { position: 'absolute', right: 16 },
  sheet: { flex: 1, backgroundColor: colors.surface },
  sheetClose: { position: 'absolute', top: 14, right: 16 },
});
