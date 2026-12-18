import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition, SlideInRight, SlideOutLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionTile, AmbientGlow, Button, colors, haptics, IconButton, size, Skeleton, space, spring, type } from '@/design';
import { useLog } from '@/lib/store';
import { imdbIdFor } from '@/modules/film-core';
import { openWhereToWatch } from '@/modules/film-where-to-watch';
import { openAddToList, useListsEnabled } from '@/modules/lists';

import { GlassChip } from './chip';
import { findTonight, surprisePick, type Outcome, type Pick } from './engine';
import { moodById, MOODS, SOURCES, TIMES, type MoodId, type SourceId, type TimeId } from './moods';
import { SurpriseReel } from './reel';
import { lastChoice, saveLastChoice } from './settings';
import { PickStack, STACK_PEEK, type LeaveDir } from './stack';

type Step = 'mood' | 'time' | 'result';
type Status = { phase: 'loading' } | { phase: 'done'; outcome: Outcome } | { phase: 'error' };

const LEAVE_MS = 300;
const stepIn = SlideInRight.springify().damping(spring.snappy.damping).stiffness(spring.snappy.stiffness);
const stepOut = SlideOutLeft.duration(220);

/**
 * Find Tonight (route /find, full-screen modal): mood, then time and source, then three picks as a
 * Wallet stack. "Not this one" springs to the next; Surprise Me lets a short reel choose.
 * Opened from the Discover card, or from Movies > Watchlist with ?source=watchlist (the roulette).
 */
export function FindTonightScreen() {
  const params = useLocalSearchParams<{ source?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { entries } = useLog();
  const listsOn = useListsEnabled();

  const [start] = useState(() => {
    const last = lastChoice();
    return params.source === 'watchlist' ? { ...last, source: 'watchlist' as SourceId } : last;
  });
  const [step, setStep] = useState<Step>('mood');
  const [mood, setMood] = useState<MoodId | null>(start.mood);
  const [time, setTime] = useState<TimeId>(start.time);
  const [source, setSource] = useState<SourceId>(start.source);
  const [status, setStatus] = useState<Status>({ phase: 'loading' });
  const [queue, setQueue] = useState<Pick[]>([]);
  const [leaving, setLeaving] = useState<{ tmdbId: number; dir: LeaveDir } | null>(null);
  const [reel, setReel] = useState<{ films: Pick[]; winner: number } | null>(null);
  const runId = useRef(0);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (advance.current) clearTimeout(advance.current); }, []);

  const close = () => router.back();

  const chooseMood = (id: MoodId | null) => {
    setMood(id);
    if (advance.current) clearTimeout(advance.current);
    // Let the chip light up for a beat before moving on.
    advance.current = setTimeout(() => setStep('time'), 240);
  };

  const run = useCallback((q: { mood: MoodId | null; time: TimeId; source: SourceId }) => {
    const id = ++runId.current;
    saveLastChoice(q);
    setStep('result');
    setStatus({ phase: 'loading' });
    setQueue([]);
    setLeaving(null);
    findTonight(q, entries)
      .then((outcome) => {
        if (id !== runId.current) return;
        setStatus({ phase: 'done', outcome });
        setQueue(outcome.picks);
        if (outcome.picks.length) haptics.success();
      })
      .catch(() => { if (id === runId.current) setStatus({ phase: 'error' }); });
  }, [entries]);

  const find = () => { haptics.commit(); run({ mood, time, source }); };

  const front = leaving ? queue.find((p) => p.tmdbId !== leaving.tmdbId) ?? null : queue[0] ?? null;

  const notThis = useCallback((dir: LeaveDir = -1) => {
    const top = queue[0];
    if (!top || leaving) return;
    haptics.commit();
    setLeaving({ tmdbId: top.tmdbId, dir });
    setTimeout(() => {
      setQueue((q) => q.filter((p) => p.tmdbId !== top.tmdbId));
      setLeaving(null);
    }, LEAVE_MS);
  }, [queue, leaving]);

  const openDetails = useCallback(async () => {
    if (!front) return;
    const id = front.imdbID ?? (await imdbIdFor(front.tmdbId));
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
  }, [front, router]);

  const addToList = async () => {
    if (!front) return;
    const id = front.imdbID ?? (await imdbIdFor(front.tmdbId));
    openAddToList([{ imdbID: id, tmdbId: front.tmdbId, title: front.title, year: front.year, poster: front.poster, backdrop: front.backdrop, genres: front.genres }]);
  };

  const whereToWatch = () => {
    if (front) openWhereToWatch({ tmdbId: front.tmdbId, imdbID: front.imdbID, title: front.title });
  };

  const surprise = () => {
    if (queue.length < 2 || leaving) return;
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

  // Card size: whatever is left between the header and the buttons.
  const chrome = 56 + 74 + 58 + 10 + size.button + space.xl + space.lg + STACK_PEEK;
  const cardH = Math.max(340, Math.min(560, height - insets.top - insets.bottom - chrome));
  const cardW = Math.min(width - size.gutter * 2, Math.round(cardH * 0.8));

  const chosenMood = moodById(mood);
  const summary = [chosenMood?.label ?? 'Any mood', TIMES.find((t) => t.id === time)?.label, SOURCES.find((s) => s.id === source)?.label].filter(Boolean).join(' · ');
  const glowArt = step === 'result' ? front?.poster ?? null : null;

  return (
    <GestureHandlerRootView style={styles.screen}>
      <AmbientGlow image={glowArt} strength={0.6} />
      {step !== 'result' && chosenMood ? (
        <Animated.View key={chosenMood.id} entering={FadeIn.duration(600)} exiting={FadeOut.duration(400)} pointerEvents="none"
          style={[styles.moodLight, { backgroundColor: chosenMood.tint, top: -width * 0.6, left: -width * 0.1, width: width * 1.2, height: width * 1.2, borderRadius: width * 0.6 }]} />
      ) : null}

      <View style={[styles.topBar, { paddingTop: insets.top + space.sm }]}>
        {step !== 'mood' ? (
          <IconButton icon="chevron.left" accessibilityLabel="Back" haptic="select"
            onPress={() => setStep(step === 'result' ? 'time' : 'mood')} />
        ) : <View style={styles.spacer} />}
        <Text style={[type.eyebrow, styles.eyebrow]}>FIND TONIGHT</Text>
        <IconButton icon="xmark" accessibilityLabel="Close" haptic="select" onPress={close} />
      </View>

      {step === 'mood' ? (
        <Animated.View key="mood" entering={FadeInDown.springify().damping(spring.snappy.damping)} exiting={stepOut} style={styles.page}>
          <Text style={styles.title}>What’s the mood?</Text>
          <Text style={styles.subtitle}>One tap. We’ll do the rest.</Text>
          <View style={styles.grid}>
            {MOODS.map((m, i) => (
              <Animated.View key={m.id} entering={FadeInDown.delay(40 + i * 35).springify().damping(18)} style={styles.cell}>
                <GlassChip label={m.label} icon={m.icon} tint={m.tint} selected={mood === m.id} onPress={() => chooseMood(m.id)} height={68} />
              </Animated.View>
            ))}
          </View>
          <Button title="Any Mood" variant="plain" haptic="select" onPress={() => chooseMood(null)} style={styles.anyMood} />
        </Animated.View>
      ) : null}

      {step === 'time' ? (
        <Animated.View key="time" entering={stepIn} exiting={stepOut} style={styles.page}>
          <Text style={styles.title}>How long have you got?</Text>
          <View style={styles.row}>
            {TIMES.map((t) => (
              <GlassChip key={t.id} label={t.label} icon={t.icon} selected={time === t.id} onPress={() => setTime(t.id)} height={60} style={styles.flex} />
            ))}
          </View>
          <Text style={[type.eyebrow, styles.section]}>FROM</Text>
          <View style={styles.sources}>
            {SOURCES.map((s) => (
              <GlassChip key={s.id} label={s.label} icon={s.icon} selected={source === s.id} onPress={() => setSource(s.id)} height={58}
                detail={s.id === 'watchlist' ? countText(entries.filter((e) => e.status === 'watchlist').length) : undefined} />
            ))}
          </View>
          <View style={[styles.bottom, { paddingBottom: insets.bottom + space.lg }]}>
            <Button title="Find Tonight’s Film" icon="sparkles" variant="primary" haptic={null} onPress={find} />
          </View>
        </Animated.View>
      ) : null}

      {step === 'result' ? (
        <Animated.View key="result" entering={stepIn} exiting={FadeOut.duration(180)} style={styles.page}>
          <Text style={styles.title}>{source === 'watchlist' ? 'From your watchlist' : source === 'rewatch' ? 'Worth another watch' : 'Tonight’s picks'}</Text>
          <Text style={styles.subtitle} onPress={() => { haptics.select(); setStep('time'); }}>{summary}</Text>
          <View style={styles.stage}>
            <Result status={status} queue={queue} leaving={leaving} cardW={cardW} cardH={cardH}
              onSwipeAway={notThis} onOpen={openDetails} source={source}
              onRetry={() => run({ mood, time, source })}
              onChangeMood={() => setStep('mood')}
              onAnything={() => { setSource('anything'); run({ mood, time, source: 'anything' }); }}
              onAddFilms={() => { router.back(); setTimeout(() => router.navigate('/search'), 350); }} />
          </View>
          {front && status.phase === 'done' ? (
            <Animated.View entering={FadeInDown.delay(120).springify().damping(18)} layout={LinearTransition.springify()}
              style={[styles.actions, { paddingBottom: insets.bottom + space.lg }]}>
              <View style={styles.row}>
                <ActionTile title="Details" icon="info.circle.fill" active onPress={openDetails} haptic="tap" />
                {listsOn ? <ActionTile title="Add to List" icon="text.badge.plus" onPress={addToList} haptic="tap" /> : null}
                <ActionTile title="Where to Watch" icon="play.tv.fill" onPress={whereToWatch} haptic="tap" grow={1.25} />
              </View>
              <View style={styles.row}>
                <Button title="Not This One" icon="xmark" variant="glass" flex haptic={null} onPress={() => notThis(-1)} />
                {queue.length > 1 ? <Button title="Surprise Me" icon="shuffle" variant="glass" flex haptic="press" onPress={surprise} /> : null}
              </View>
            </Animated.View>
          ) : null}
        </Animated.View>
      ) : null}

      {reel ? (
        <SurpriseReel films={reel.films.map((p) => ({ key: p.tmdbId, poster: p.poster, title: p.title }))} winner={reel.winner} onDone={reelDone} />
      ) : null}
    </GestureHandlerRootView>
  );
}

const countText = (n: number) => (n ? `${n} film${n === 1 ? '' : 's'}` : 'Empty');

function Result({ status, queue, leaving, cardW, cardH, source, onSwipeAway, onOpen, onRetry, onChangeMood, onAnything, onAddFilms }: {
  status: Status; queue: Pick[]; leaving: { tmdbId: number; dir: LeaveDir } | null; cardW: number; cardH: number; source: SourceId;
  onSwipeAway: (dir: LeaveDir) => void; onOpen: () => void; onRetry: () => void; onChangeMood: () => void; onAnything: () => void; onAddFilms: () => void;
}) {
  const visible = useMemo(() => queue.slice(0, leaving ? 4 : 3), [queue, leaving]);

  if (status.phase === 'loading') {
    return (
      <View style={{ width: cardW, height: cardH + STACK_PEEK }}>
        <Skeleton width={cardW * 0.9} height={cardH} radius={28} style={[styles.ghost, { top: 0, left: cardW * 0.05, opacity: 0.4 }]} />
        <Skeleton width={cardW} height={cardH} radius={28} style={[styles.ghost, { top: STACK_PEEK }]} />
        <Animated.Text entering={FadeIn.delay(300)} style={[styles.loading, { top: STACK_PEEK + cardH / 2 - 10 }]}>Finding tonight’s film…</Animated.Text>
      </View>
    );
  }
  if (status.phase === 'error') {
    return <Calm icon="wifi.exclamationmark" title="Couldn’t reach the films" body="Check your connection and try again."
      primary={{ title: 'Try Again', onPress: onRetry }} />;
  }
  const { outcome } = status;
  if (outcome.empty === 'watchlist') {
    return <Calm icon="bookmark" title="Your watchlist is empty" body="Add films you want to see, and the roulette will choose from them."
      primary={{ title: 'Find Films to Add', onPress: onAddFilms }} secondary={{ title: 'Pick From Anything', onPress: onAnything }} />;
  }
  if (outcome.empty === 'rewatch') {
    return <Calm icon="heart" title="Nothing to rewatch yet" body="Rate films four stars or more, or heart them, and they’ll come back here."
      primary={{ title: 'Pick From Anything', onPress: onAnything }} />;
  }
  if (!outcome.picks.length) {
    return <Calm icon="film.stack" title="Nothing fits just yet" body="Try another mood, or give yourself a little more time."
      primary={{ title: 'Change Mood', onPress: onChangeMood }} secondary={{ title: 'Try Again', onPress: onRetry }} />;
  }
  if (!queue.length) {
    return <Calm icon="checkmark.circle" title="That’s every pick" body={source === 'anything' ? 'Try another mood for a fresh three.' : 'Spin again for a fresh draw.'}
      primary={{ title: source === 'anything' ? 'Change Mood' : 'Spin Again', onPress: source === 'anything' ? onChangeMood : onRetry }} />;
  }
  return <PickStack picks={visible} width={cardW} height={cardH} leaving={leaving} onSwipeAway={onSwipeAway} onOpen={onOpen} />;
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
  title: { ...type.title1, marginTop: space.lg },
  subtitle: { ...type.subheadline, marginTop: 4, marginBottom: space.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  cell: { width: '48.4%' },
  anyMood: { alignSelf: 'center', marginTop: space.lg },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  section: { marginTop: space.xxl, marginBottom: space.md },
  sources: { gap: 10 },
  bottom: { marginTop: 'auto' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: 10, paddingTop: space.lg },
  ghost: { position: 'absolute' },
  loading: { ...type.subheadline, position: 'absolute', left: 0, right: 0, textAlign: 'center' },
  calm: { alignItems: 'center', gap: space.sm, paddingHorizontal: space.xl },
  center: { textAlign: 'center' },
  calmButton: { marginTop: space.lg, alignSelf: 'stretch' },
});
