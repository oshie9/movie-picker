import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  FadeIn, FadeInDown, FadeOut, FadeOutUp, SlideInRight, SlideOutLeft, useAnimatedStyle, useSharedValue, withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientGlow, Button, colors, haptics, IconButton, size, Skeleton, space, spring, type } from '@/design';
import { useLog } from '@/lib/store';
import type { FilmDetails, LogEntry } from '@/lib/types';
import { imdbIdFor } from '@/modules/film-core';

import { GlassChip } from './chip';
import { QueueDeck, type DeckLabels, type QueueChoice } from './deck';
import { openQueue, surprisePick, type Pick, type Query, type QueueSource } from './engine';
import { QueueFilters } from './filters';
import { MAX_MOODS, MOODS, moodsByIds, type MoodId, type SourceId, type TimeId } from './moods';
import { SurpriseReel } from './reel';
import { lastChoice, saveLastChoice } from './settings';

type Phase = 'mood' | 'queue';
type Status = 'loading' | 'ready' | 'error' | 'empty-watchlist' | 'empty-rewatch' | 'done';

/** Ask for this many at a time; top up when fewer than LOW are waiting. */
const BATCH = 8;
const LOW = 5;
/** Films swiped this app session (any choice): never served again tonight, whatever the filters. */
const swiped = new Set<number>();

const stepIn = SlideInRight.springify().damping(spring.snappy.damping).stiffness(spring.snappy.stiffness);
const stepOut = SlideOutLeft.duration(220);

const LABELS: Record<SourceId, DeckLabels> = {
  anything: { save: 'Watchlist', saveIcon: 'bookmark.fill', seen: 'Seen It' },
  watchlist: { save: 'Keep', saveIcon: 'checkmark', seen: 'Seen It' },
  rewatch: { save: 'Rewatch', saveIcon: 'arrow.counterclockwise', seen: 'Not Now' },
};

/**
 * The Discovery Queue (route /find). Pick up to two moods (they blend), then Go: an endless swipe deck.
 * Right adds to your Watchlist, left passes, up marks it Seen. Length and source sit as small pills at the
 * top and refresh the queue. Opened from the Discover card, or from Movies > Watchlist with
 * ?source=watchlist (Watchlist Roulette), which goes straight to the queue.
 */
export function DiscoveryQueueScreen() {
  const params = useLocalSearchParams<{ source?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { entries, get, update } = useLog();
  const entriesRef = useRef(entries);
  useEffect(() => { entriesRef.current = entries; }, [entries]);

  const roulette = params.source === 'watchlist';
  const [start] = useState(() => {
    const last = lastChoice();
    return roulette ? { ...last, moods: [] as MoodId[], source: 'watchlist' as SourceId } : last;
  });
  const [phase, setPhase] = useState<Phase>(roulette ? 'queue' : 'mood');
  const [moods, setMoods] = useState<MoodId[]>(start.moods);
  const [time, setTime] = useState<TimeId>(start.time);
  const [source, setSource] = useState<SourceId>(start.source);
  const [status, setStatus] = useState<Status>('loading');
  const [queue, setQueue] = useState<Pick[]>([]);
  /** The engine has nothing more for this question. */
  const [dry, setDry] = useState(false);
  const [reel, setReel] = useState<{ films: Pick[]; winner: number } | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; icon: SFSymbol } | null>(null);

  const feed = useRef<{ src: QueueSource; gen: number; busy: boolean; done: boolean } | null>(null);
  const gen = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  /** Ask the engine for more, unless it's already asking or has run dry. */
  const topUp = useCallback(() => {
    const f = feed.current;
    if (!f || f.busy || f.done) return;
    f.busy = true;
    f.src.next(BATCH)
      .then((b) => {
        if (f.gen !== gen.current) return;
        f.busy = false;
        if (b.empty) { f.done = true; setStatus(b.empty === 'watchlist' ? 'empty-watchlist' : 'empty-rewatch'); return; }
        if (b.done || !b.picks.length) { f.done = true; setDry(true); }
        setQueue((q) => {
          const have = new Set(q.map((p) => p.tmdbId));
          const next = [...q, ...b.picks.filter((p) => !have.has(p.tmdbId) && !swiped.has(p.tmdbId))];
          setStatus(next.length ? 'ready' : 'done');
          return next;
        });
      })
      .catch(() => {
        if (f.gen !== gen.current) return;
        f.busy = false;
        setQueue((q) => { if (!q.length) setStatus('error'); return q; });
      });
  }, []);

  /** A fresh queue for a question; the films arrive through topUp. */
  const openFeed = useCallback((q: Query) => {
    saveLastChoice(q);
    const g = ++gen.current;
    feed.current = { src: openQueue(q, entriesRef.current, swiped), gen: g, busy: false, done: false };
    topUp();
  }, [topUp]);

  const startQueue = useCallback((q: Query) => {
    setQueue([]);
    setStatus('loading');
    setDry(false);
    openFeed(q);
  }, [openFeed]);

  // Watchlist Roulette opens straight onto the queue (the screen starts out loading).
  useEffect(() => {
    if (roulette) openFeed({ moods: start.moods, time: start.time, source: start.source });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep a few films waiting behind the card on screen.
  useEffect(() => {
    if (phase === 'queue' && status === 'ready' && queue.length < LOW) topUp();
  }, [phase, status, queue.length, topUp]);

  const toggleMood = (id: MoodId) => {
    setMoods((cur) => {
      if (cur.includes(id)) return cur.filter((m) => m !== id);
      // A third pick replaces the oldest, so the newest two always blend.
      return [...cur, id].slice(-MAX_MOODS);
    });
  };

  const go = (chosen: MoodId[]) => {
    haptics.commit();
    setMoods(chosen);
    setPhase('queue');
    startQueue({ moods: chosen, time, source });
  };

  const changeTime = (t: TimeId) => { setTime(t); startQueue({ moods, time: t, source }); };
  const changeSource = (s: SourceId) => { setSource(s); startQueue({ moods, time, source: s }); };

  const say = (text: string, icon: SFSymbol) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, icon });
    toastTimer.current = setTimeout(() => setToast(null), 1400);
  };

  /** Log facts for a film we only know from TMDB. The film page fills in the rest when it's opened. */
  const detailsFor = (p: Pick, imdbID: string, prev: LogEntry | undefined): FilmDetails => ({
    imdbID, title: p.title, year: p.year, rated: null, runtimeMinutes: p.runtime ?? prev?.runtimeMinutes ?? null,
    genres: prev?.genres.length ? prev.genres : p.genres, director: prev?.director ?? null, countries: prev?.countries ?? [],
    writer: null, actors: [], logline: p.logline, imdbRating: null, rottenTomatoes: null,
    poster: prev?.poster ?? p.poster, backdrop: prev?.backdrop ?? p.backdrop,
  });

  const choose = useCallback(async (film: Pick, choice: QueueChoice) => {
    swiped.add(film.tmdbId);
    setQueue((q) => q.filter((p) => p.tmdbId !== film.tmdbId));
    const acts = (choice === 'save' && source === 'anything') || (choice === 'seen' && source !== 'rewatch');
    if (!acts) return;
    const id = film.imdbID ?? (await imdbIdFor(film.tmdbId).catch(() => null));
    if (!id) { say('Couldn’t save that one', 'exclamationmark.triangle'); return; }
    const prev = get(id);
    if (choice === 'save') {
      if (!prev) update(detailsFor(film, id, prev), { status: 'watchlist', rating: null });
      say(prev?.status === 'watched' ? 'Already seen' : 'Added to Watchlist', 'bookmark.fill');
    } else {
      if (prev?.status !== 'watched') update(detailsFor(film, id, prev), { status: 'watched' });
      say('Marked as Seen', 'eye.fill');
    }
  }, [source, get, update]);

  const openDetails = useCallback(async (film: Pick) => {
    const id = film.imdbID ?? (await imdbIdFor(film.tmdbId).catch(() => null));
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
  }, [router]);

  const surprise = () => {
    if (queue.length < 2) return;
    const films = queue.slice(0, 8);
    setReel({ films, winner: surprisePick(films) });
  };
  const reelDone = useCallback(() => {
    if (reel) {
      const chosen = reel.films[reel.winner];
      setQueue((q) => [chosen, ...q.filter((p) => p.tmdbId !== chosen.tmdbId)]);
    }
    setReel(null);
  }, [reel]);

  const chosen = moodsByIds(moods);
  const moodTitle = chosen.length ? chosen.map((m) => m.label).join(' + ') : 'Any Mood';
  const glowArt = phase === 'queue' ? queue[0]?.poster ?? null : null;
  const hint = chosen.length === 0 ? 'Pick one, or blend two.' : chosen.length === 1 ? 'Add another to blend them.' : 'Blended. Tap one to swap it.';

  return (
    <GestureHandlerRootView style={styles.screen}>
      <AmbientGlow image={glowArt} strength={0.6} />
      {phase === 'mood' ? chosen.map((m, i) => (
        <Animated.View key={m.id} entering={FadeIn.duration(600)} exiting={FadeOut.duration(400)} pointerEvents="none"
          style={[styles.moodLight, {
            backgroundColor: m.tint, top: -width * 0.65, width: width * 1.1, height: width * 1.1, borderRadius: width * 0.55,
            left: chosen.length === 1 ? -width * 0.05 : i === 0 ? -width * 0.55 : width * 0.45,
          }]} />
      )) : null}

      <View style={[styles.topBar, { paddingTop: insets.top + space.sm }]}>
        {phase === 'queue' ? (
          <IconButton icon="chevron.left" accessibilityLabel="Moods" haptic="select" onPress={() => setPhase('mood')} />
        ) : <View style={styles.spacer} />}
        <Text style={[type.eyebrow, styles.eyebrow]}>DISCOVERY QUEUE</Text>
        <IconButton icon="xmark" accessibilityLabel="Close" haptic="select" onPress={() => router.back()} />
      </View>

      {phase === 'mood' ? (
        <Animated.View key="mood" entering={FadeInDown.springify().damping(spring.snappy.damping)} exiting={stepOut}
          style={[styles.page, { paddingBottom: insets.bottom + space.lg }]}>
          <Text style={styles.title}>What’s the mood?</Text>
          <Text style={styles.subtitle}>{hint}</Text>
          <View style={styles.grid}>
            {MOODS.map((m, i) => (
              <Animated.View key={m.id} entering={FadeInDown.delay(30 + i * 28).springify().damping(18)} style={styles.cell}>
                <GlassChip label={m.label} icon={m.icon} tint={m.tint} pill height={54}
                  selected={moods.includes(m.id)} onPress={() => toggleMood(m.id)} />
              </Animated.View>
            ))}
          </View>
          <View style={styles.goRow}>
            <Button title="Any Mood" variant="glass" haptic="press" onPress={() => go([])} style={styles.anyMood}
              accessibilityLabel="Any mood: swipe on your taste alone" />
            <GoButton enabled={moods.length > 0} onPress={() => go(moods)} />
          </View>
        </Animated.View>
      ) : (
        <Animated.View key="queue" entering={roulette ? FadeIn.duration(250) : stepIn} style={[styles.page, { paddingBottom: insets.bottom + space.sm }]}>
          <View style={styles.queueHead}>
            <Text style={styles.queueTitle} numberOfLines={1} onPress={() => { haptics.select(); setPhase('mood'); }}>
              {source === 'watchlist' && !chosen.length ? 'Watchlist Roulette' : moodTitle}
            </Text>
            {chosen.length ? (
              <View style={styles.headIcons}>
                {chosen.map((m) => <SymbolView key={m.id} name={m.icon} size={16} weight="semibold" tintColor={m.tint} />)}
              </View>
            ) : null}
          </View>
          <QueueFilters time={time} source={source} onTime={changeTime} onSource={changeSource} />
          <View style={styles.deckArea}>
            {status === 'ready' && queue.length ? (
              <QueueDeck films={queue} labels={LABELS[source]} onChoose={choose} onOpen={openDetails}
                onSurprise={queue.length > 1 ? surprise : undefined} />
            ) : (
              <QueueState status={status === 'ready' && dry ? 'done' : status}
                onRetry={() => startQueue({ moods, time, source })}
                onMoods={() => setPhase('mood')}
                onAnything={() => changeSource('anything')}
                onAddFilms={() => { router.back(); setTimeout(() => router.navigate('/search'), 350); }} />
            )}
          </View>
          {toast ? (
            <Animated.View key={toast.id} entering={FadeInDown.springify().damping(18)} exiting={FadeOutUp.duration(220)} pointerEvents="none"
              style={[styles.toast, { top: 118 }]}>
              <SymbolView name={toast.icon} size={13} weight="semibold" tintColor={colors.onPrimary} />
              <Text style={styles.toastText}>{toast.text}</Text>
            </Animated.View>
          ) : null}
        </Animated.View>
      )}

      {reel ? (
        <SurpriseReel films={reel.films.map((p) => ({ key: p.tmdbId, poster: p.poster, title: p.title }))} winner={reel.winner} onDone={reelDone} />
      ) : null}
    </GestureHandlerRootView>
  );
}

/** Warm-white glass "Go": dimmed and still until a mood is picked, then it wakes on a spring. */
function GoButton({ enabled, onPress }: { enabled: boolean; onPress: () => void }) {
  const on = useSharedValue(enabled ? 1 : 0);
  useEffect(() => { on.set(withSpring(enabled ? 1 : 0, spring.gentle)); }, [enabled, on]);
  const style = useAnimatedStyle(() => ({ opacity: 0.32 + 0.68 * on.get(), transform: [{ scale: 0.97 + 0.03 * on.get() }] }));
  return (
    <Animated.View style={[styles.go, style]}>
      <Button title="Go" icon="play.fill" variant="primary" haptic={null} disabled={!enabled} onPress={onPress} />
    </Animated.View>
  );
}

function QueueState({ status, onRetry, onMoods, onAnything, onAddFilms }: {
  status: Status; onRetry: () => void; onMoods: () => void; onAnything: () => void; onAddFilms: () => void;
}) {
  if (status === 'loading' || status === 'ready') {
    return (
      <View style={styles.loadingWrap}>
        <Skeleton width="100%" height="100%" radius={26} style={styles.skeleton} />
        <Animated.Text entering={FadeIn.delay(300)} style={styles.loading}>Lining up films…</Animated.Text>
      </View>
    );
  }
  if (status === 'error') {
    return <Calm icon="wifi.exclamationmark" title="Couldn’t reach the films" body="Check your connection and try again."
      primary={{ title: 'Try Again', onPress: onRetry }} />;
  }
  if (status === 'empty-watchlist') {
    return <Calm icon="bookmark" title="Your watchlist is empty" body="Swipe right on Anything to fill it, or search for films to add."
      primary={{ title: 'Swipe on Anything', onPress: onAnything }} secondary={{ title: 'Find Films to Add', onPress: onAddFilms }} />;
  }
  if (status === 'empty-rewatch') {
    return <Calm icon="heart" title="Nothing to rewatch yet" body="Rate films four stars or more, or heart them, and they’ll come back here."
      primary={{ title: 'Swipe on Anything', onPress: onAnything }} />;
  }
  return <Calm icon="checkmark.circle" title="You’ve seen the lot" body="That’s every film for this mix. Try another mood or length."
    primary={{ title: 'Change Mood', onPress: onMoods }} secondary={{ title: 'Start Again', onPress: onRetry }} />;
}

function Calm({ icon, title, body, primary, secondary }: {
  icon: SFSymbol; title: string; body: string; primary: { title: string; onPress: () => void }; secondary?: { title: string; onPress: () => void };
}) {
  return (
    <Animated.View entering={FadeIn.duration(320)} style={styles.calm}>
      <SymbolView name={icon} size={40} weight="light" tintColor={colors.textSecondary} />
      <Text style={[type.title3, styles.center]}>{title}</Text>
      <Text style={[type.subheadline, styles.center]}>{body}</Text>
      <Button title={primary.title} variant="primary" onPress={primary.onPress} style={styles.calmButton} />
      {secondary ? <Button title={secondary.title} variant="plain" haptic="select" onPress={secondary.onPress} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.backgroundDeep },
  moodLight: { position: 'absolute', opacity: 0.16 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: size.gutter, paddingBottom: space.sm },
  spacer: { width: size.iconButton },
  eyebrow: { color: colors.warmLight },
  page: { flex: 1, paddingHorizontal: size.gutter },
  title: { ...type.title1, marginTop: space.md },
  subtitle: { ...type.subheadline, marginTop: 4, marginBottom: space.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  cell: { width: '48.4%' },
  goRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 'auto', paddingTop: space.lg },
  anyMood: { paddingHorizontal: 20 },
  go: { flex: 1 },
  queueHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2, marginBottom: space.md },
  queueTitle: { ...type.title2, fontWeight: '800', flexShrink: 1 },
  headIcons: { flexDirection: 'row', gap: 6 },
  deckArea: { flex: 1, marginTop: space.md },
  loadingWrap: { flex: 1, marginBottom: 96, marginHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  skeleton: { position: 'absolute', top: 4, bottom: 0, left: 0, right: 0, opacity: 0.6 },
  loading: { ...type.subheadline },
  calm: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  center: { textAlign: 'center' },
  calmButton: { marginTop: space.lg, alignSelf: 'stretch' },
  toast: {
    position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 32,
    borderRadius: 16, backgroundColor: colors.primaryFill,
  },
  toastText: { ...type.footnote, fontWeight: '700', color: colors.onPrimary },
});
