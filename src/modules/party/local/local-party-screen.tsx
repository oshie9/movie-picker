import { LinearGradient } from 'expo-linear-gradient';
import { Stack, usePreventRemove, useNavigation } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientGlow, Button, colors, haptics, IconButton, prefetchImages, SkeletonPoster, space } from '@/design';
import { useLog } from '@/lib/store';

import { DetailsSheet, SwipeDeck, type Choice, type DeckFilm } from '../swipe-deck';
import { buildLocalDeck, drawOne, shuffledFor } from './deck';
import type { FinalCard } from './final-three';
import { HoldPill } from './hold-button';
import { Leaderboard, rankCards } from './leaderboard';
import { MatchPill, type MatchEvent } from './match-pill';
import { leavePartyPage } from '../leave';
import { takePresetDeck } from './preset';
// The old pedestal reveal (./reveal Reveal) is kept but no longer routed; The Spotlight replaced it.
import type { Winner } from './reveal';
import { SafeSpotlight } from './spotlight';
import { clearSession, loadSession, saveSession, swipesSoFar, type Game } from './session';
import { loadSettings, playerName, saveSettings, type LocalSettings } from './settings';
import { SetupFlow } from './setup-flow';
import { SafeReel, ShuffleReel } from './shuffle-reel';
import { newBracket, seedsFor } from './solo/bracket';
import { HeadToHead } from './solo/head-to-head';
import { SoloEmpty } from './solo/solo-empty';

type Phase =
  | { kind: 'setup' }
  | { kind: 'loading' }
  | { kind: 'handoff'; player: number }
  | { kind: 'swipe'; player: number }
  | { kind: 'results' }
  /** "Just me": the keepers go head to head (game.bracket). */
  | { kind: 'bracket' }
  | { kind: 'reveal'; winner: Winner };

/**
 * Pass-the-phone party: everyone swipes the same films on one phone, then the matches show up.
 * While a party is running the screen is locked: no edge swipe can pop it, and leaving asks first.
 * Every swipe is saved (session.ts), so even if the app closes the party picks up where it was.
 */
export function LocalPartyScreen() {
  const { entries } = useLog();
  const [settings, setSettings] = useState<LocalSettings>(loadSettings);
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
  const [game, setGame] = useState<Game | null>(null);
  // A deck handed over by another page (startPartyWithFilms): skip straight to who's watching.
  const [preset] = useState(takePresetDeck);
  const navigation = useNavigation();
  // The room behind setup: the ready-made deck's posters, else your favourites and best-rated first.
  const setupPosters = useMemo(() => {
    const src = preset ? preset.films.map((f) => f.poster) : [...entries]
      .sort((x, y) => Number(y.favorite) - Number(x.favorite) || (y.rating ?? 0) - (x.rating ?? 0))
      .map((e) => e.poster);
    return [...new Set(src.filter((p): p is string => !!p && p !== 'N/A'))].slice(0, 20);
  }, [preset, entries]);

  // Second lock, in case iOS starts a back swipe anyway: React Navigation cancels the pop natively
  // and asks first. The ✕ goes through the same path.
  // Once you've chosen to end the party, nothing may hold the screen back (it used to: you got stuck).
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const inParty = !leaving && phase.kind !== 'setup' && phase.kind !== 'reveal';
  const solo = !!game?.solo;
  const endTitle = solo ? 'Stop Picking?' : 'End This Party?';
  const endBody = solo ? 'Your choices so far will be lost.' : 'Everyone’s choices will be lost.';
  const endParty = () => {
    clearSession();
    leavingRef.current = true;
    setLeaving(true);
  };
  usePreventRemove(inParty, ({ data }) => {
    if (leavingRef.current) { navigation.dispatch(data.action); return; }
    Alert.alert(endTitle, endBody, [
      { text: 'Keep Going', style: 'cancel' },
      { text: solo ? 'Stop' : 'End Party', style: 'destructive', onPress: () => { endParty(); navigation.dispatch(data.action); } },
    ]);
  });
  // The ✕ asks itself, then leaves once the lock is off (next frame, after it has been lifted).
  useEffect(() => {
    if (!leaving) return;
    const id = requestAnimationFrame(leavePartyPage);
    return () => cancelAnimationFrame(id);
  }, [leaving]);

  // A party left unfinished? Offer to carry on (not when a ready-made deck was just chosen).
  useEffect(() => {
    if (preset) return;
    const saved = loadSession(Date.now());
    if (!saved) return;
    const n = swipesSoFar(saved.game);
    const left = saved.game.bracket?.round.length;
    Alert.alert(
      saved.game.solo ? 'Continue Where You Left Off?' : 'Continue Your Party?',
      saved.game.solo
        ? saved.phase.kind === 'bracket' && left ? `${left} films still in the running` : `${n} ${n === 1 ? 'swipe' : 'swipes'} so far`
        : `${saved.game.players.join(', ')} · ${n} ${n === 1 ? 'swipe' : 'swipes'} so far`,
      [
        { text: 'Start New', style: 'destructive', onPress: clearSession },
        { text: 'Continue', style: 'cancel', onPress: () => { setGame(saved.game); setPhase(saved.phase); } },
      ],
    );
  }, [preset]);

  // Save after every change.
  useEffect(() => {
    if (!game) return;
    if (phase.kind === 'handoff' || phase.kind === 'swipe' || phase.kind === 'results' || phase.kind === 'bracket') saveSession(game, phase, Date.now());
  }, [game, phase]);

  const update = (patch: Partial<LocalSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
  };

  const start = async () => {
    setPhase({ kind: 'loading' });
    try {
      const deck = preset ? preset.films : await buildLocalDeck(entries, settings);
      if (deck.length < 2) {
        Alert.alert('Not Enough Films', 'Try choosing more genres or including rewatches.');
        setPhase({ kind: 'setup' });
        return;
      }
      if (settings.solo) {
        // Just you: no hand-off screen, straight into the deck.
        setGame({ deck, players: ['You'], orders: [shuffledFor(deck)], choices: [{}], solo: true });
        setPhase({ kind: 'swipe', player: 0 });
        return;
      }
      const players = settings.players.map((_, i) => playerName(settings.players, i));
      const shared = shuffledFor(deck);
      const orders = players.map(() => (settings.shuffleEach ? shuffledFor(deck) : shared));
      setGame({ deck, players, orders, choices: players.map(() => ({})) });
      setPhase({ kind: 'handoff', player: 0 });
    } catch {
      Alert.alert('Couldn’t Load Films', 'Check your internet connection and try again.');
      setPhase({ kind: 'setup' });
    }
  };

  /** Solo, after the swipe round: 0 kept = a calm retry, 1 = straight to the Spotlight, else the bracket. */
  const finishSolo = (g: Game) => {
    const seeds = seedsFor(g.deck, g.choices[0] ?? {});
    if (seeds.length === 1) { crown(g, seeds[0]); return; }
    setGame({ ...g, bracket: seeds.length ? newBracket(seeds) : undefined });
    setPhase({ kind: 'bracket' });
  };
  const crown = (g: Game, key: string) => {
    const film = g.deck.find((f) => f.key === key);
    if (!film) return;
    clearSession();
    haptics.success();
    const love = g.choices[0]?.[key] === 'love' ? 1 : 0;
    // No table to show: it was just you.
    setPhase({ kind: 'reveal', winner: { film, yes: 1, love, players: 1, fans: [], everyone: [], picks: [] } });
  };
  const again = () => {
    clearSession();
    setGame(null);
    setPhase({ kind: 'setup' });
  };

  const close = () => {
    if (!inParty) { leavePartyPage(); return; }
    Alert.alert(endTitle, endBody, [
      { text: 'Keep Going', style: 'cancel' },
      { text: solo ? 'Stop' : 'End Party', style: 'destructive', onPress: endParty },
    ]);
  };

  let body;
  if (phase.kind === 'setup') body = (
    <SetupFlow
      settings={settings}
      update={update}
      onStart={start}
      preset={preset && { title: preset.title, count: preset.films.length }}
      posters={setupPosters}
    />
  );
  else if (phase.kind === 'reveal') body = <SafeSpotlight winner={phase.winner} />;
  else if (phase.kind === 'loading' || !game) body = <Loading />;
  else if (phase.kind === 'handoff') {
    body = (
      <Handoff
        name={game.players[phase.player]}
        first={phase.player === 0}
        count={game.deck.length}
        onReady={() => setPhase({ kind: 'swipe', player: phase.player })}
      />
    );
  } else if (phase.kind === 'swipe') {
    const p = phase.player;
    // A film is a match when everyone before this player said yes to it too.
    const isMatch = (film: DeckFilm) =>
      p > 0 && game.choices.slice(0, p).every((c) => c[film.key] === 'yes' || c[film.key] === 'love');
    body = (
      <Swiping
        key={p}
        name={game.players[p]}
        order={game.orders[p]}
        choices={game.choices[p]}
        player={p}
        players={game.players.length}
        isMatch={isMatch}
        onPick={(key, choice) => setGame((g) => {
          if (!g) return g;
          const mine = { ...g.choices[p] };
          if (choice) mine[key] = choice;
          else delete mine[key];
          return { ...g, choices: g.choices.map((c, i) => (i === p ? mine : c)) };
        })}
        allowLove={settings.loveSwipe}
        solo={!!game.solo}
        onDone={() => {
          haptics.success();
          if (game.solo && settings.soloBracket) { finishSolo(game); return; }
          setPhase(p + 1 < game.players.length ? { kind: 'handoff', player: p + 1 } : { kind: 'results' });
        }}
      />
    );
  } else if (phase.kind === 'bracket') {
    body = game.bracket ? (
      <HeadToHead
        bracket={game.bracket}
        films={new Map(game.deck.map((f) => [f.key, f]))}
        onChange={(bracket) => setGame((g) => (g ? { ...g, bracket } : g))}
        onChampion={(key) => crown(game, key)}
      />
    ) : <SoloEmpty onAgain={start} onSettings={again} />;
  } else {
    body = (
      <Results
        game={game}
        onLock={(winner) => { clearSession(); setPhase({ kind: 'reveal', winner }); }}
        onAgain={() => {
          clearSession();
          setGame(null);
          setPhase({ kind: 'setup' });
        }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      {/* Locked while a party is on: the edge swipe used to pop this screen mid-swipe. */}
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false, animationMatchesGesture: false }} />
      {body}
      {phase.kind === 'setup' || phase.kind === 'reveal' ? null : <CloseButton onPress={close} />}
    </View>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return <IconButton icon="xmark" accessibilityLabel="End party" onPress={onPress} style={[styles.close, { top: insets.top + 6 }]} />;
}

function Loading() {
  return (
    <View style={styles.center}>
      <SkeletonPoster width={180} />
      <Text style={[styles.lead, { textAlign: 'center', marginTop: space.lg }]}>Finding films…</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Hand-off and swiping
// ---------------------------------------------------------------------------

function Handoff({ name, first, count, onReady }: { name: string; first: boolean; count: number; onReady: () => void }) {
  return (
    <View style={styles.center}>
      <LinearGradient colors={['#2A2010', colors.background]} style={StyleSheet.absoluteFill} />
      <SymbolView name={first ? 'hand.draw.fill' : 'iphone.gen3.radiowaves.left.and.right'} size={52}
        tintColor={colors.text} type="hierarchical" />
      <Text style={[styles.h1, { textAlign: 'center', marginTop: space.lg }]}>
        {first ? name : `Pass to ${name}`}
      </Text>
      <Text style={[styles.lead, { textAlign: 'center' }]}>
        {first ? `${count} films. Right for yes, left for no.` : 'Matches light up as you go.'}
      </Text>
      <Button title={first ? 'Start' : `I’m ${name}`} onPress={onReady} style={{ alignSelf: 'stretch', marginTop: space.xxl }} />
    </View>
  );
}

function Swiping({ name, player, players, order, choices, isMatch, onPick, onDone, allowLove, solo }: {
  name: string;
  solo?: boolean;
  player: number;
  players: number;
  allowLove: boolean;
  order: DeckFilm[];
  choices: Record<string, Choice>;
  isMatch: (film: DeckFilm) => boolean;
  /** Records (or, with null, clears) one choice. Safe to call several times between renders. */
  onPick: (key: string, choice: Choice | null) => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [history, setHistory] = useState<string[]>([]);
  const [match, setMatch] = useState<MatchEvent | null>(null);
  const remaining = order.filter((f) => !choices[f.key]);
  const done = order.length - remaining.length;

  // This player has seen every film: hand on.
  const finished = order.length > 0 && done >= order.length;
  useEffect(() => {
    if (finished) onDone();
    // onDone is a fresh function each render; only the moment of finishing matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const choose = (film: DeckFilm, choice: Choice) => {
    onPick(film.key, choice);
    setHistory((h) => [...h, film.key]);
    if (choice !== 'no' && isMatch(film)) setMatch((m) => ({ id: (m?.id ?? 0) + 1, title: film.title }));
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    onPick(last, null);
    setHistory((h) => h.slice(0, -1));
  };

  return (
    <View style={{ flex: 1 }}>
      <AmbientGlow image={remaining[0]?.poster ?? remaining[0]?.backdrop} strength={0.55} />
      <View style={{ flex: 1, paddingTop: insets.top + 4, paddingHorizontal: space.lg, paddingBottom: Math.max(insets.bottom, 12) }}>
        <View style={styles.swipeTop}>
          <View style={styles.swipeTitle}>
            <SymbolView name={solo ? 'person' : 'person.2'} size={22} weight="light" tintColor={colors.text} />
            <Text style={styles.swipeName} numberOfLines={1}>{solo ? 'Keep or Pass' : name}</Text>
            <Text style={styles.swipeCount}>
              {players > 1 ? `Player ${player + 1} of ${players}  ·  ` : ''}{Math.min(done + 1, order.length)} of {order.length}
            </Text>
          </View>
          <IconButton icon="arrow.uturn.backward" accessibilityLabel="Undo last swipe" onPress={undo} haptic="select"
            disabled={!history.length} style={styles.undo} />
        </View>
        <Segments players={players} player={player} fraction={order.length ? done / order.length : 0} />
        <SwipeDeck films={remaining} onChoose={choose} allowLove={allowLove} />
      </View>
      <MatchPill event={match} top={insets.top + 4} />
    </View>
  );
}

/** One segment per player, like the page dots in Apple TV: done ones full, yours filling as you go. */
function Segments({ players, player, fraction }: { players: number; player: number; fraction: number }) {
  const [fill] = useState(() => new Animated.Value(fraction));
  useEffect(() => {
    Animated.timing(fill, { toValue: fraction, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [fraction, fill]);
  return (
    <View style={styles.segments}>
      {Array.from({ length: players }, (_, i) => (
        <View key={i} style={[styles.segment, i === player && styles.segmentNow]}>
          {i < player ? <View style={styles.segmentFill} /> : null}
          {i === player ? <Animated.View style={[styles.segmentFill, { transform: [{ scaleX: fill }] }]} /> : null}
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Results: the final three, then hold to lock it in
// ---------------------------------------------------------------------------

type Tally = FinalCard;

function tally(game: Game): Tally[] {
  return game.deck
    .map((film) => {
      let yes = 0;
      let love = 0;
      game.choices.forEach((c) => {
        const choice = c[film.key];
        if (choice === 'yes' || choice === 'love') yes += 1;
        if (choice === 'love') love += 1;
      });
      return { film, yes, love };
    })
    .filter((t) => t.yes > 0)
    .sort((a, b) => b.yes - a.yes || b.love - a.love);
}

function Results({ game, onAgain, onLock }: { game: Game; onAgain: () => void; onLock: (winner: Winner) => void }) {
  const insets = useSafeAreaInsets();
  const everyone = game.players.length;
  // Every film anyone picked, most votes first, with who picked it.
  const [cards] = useState(() => rankCards(tally(game), game.players, game.choices));
  const matches = cards.filter((t) => t.yes === everyone).length;
  // Shuffle: a tie for first shuffles only the tied films; otherwise every picked film goes in.
  // (The group can still just tap one of the tied films to choose it outright.)
  const shufflePool = useMemo(() => {
    const top = cards.map((c, i) => ({ c, i })).filter(({ c }) => c.rank === 1);
    return top.length > 1 ? top.map(({ i }) => i) : cards.map((_, i) => i);
  }, [cards]);
  const [selected, setSelected] = useState(0);
  const [reel, setReel] = useState<{ winner: number } | null>(null);
  const rolling = reel !== null;
  const [info, setInfo] = useState<DeckFilm | null>(null);
  const [fade] = useState(() => new Animated.Value(1));
  // Warm the posters now, so the reel never waits on one.
  useEffect(() => { prefetchImages(cards.map((c) => c.film.poster)); }, [cards]);

  /** Shuffle: the winner is drawn first, then the reel is rigged to land on it. */
  const shuffle = () => {
    if (rolling || shufflePool.length < 2) return;
    const winner = drawOne(shufflePool) ?? shufflePool[0];
    setReel({ winner });
  };
  const reelFilms = useMemo(() => shufflePool.map((i) => ({
    key: cards[i].film.key, poster: cards[i].film.poster, title: cards[i].film.title,
  })), [shufflePool, cards]);
  const chosen = useRef(false);
  const landed = () => {
    const w = reel ? shufflePool[reel.winner] : undefined;
    if (w === undefined || chosen.current) return;
    chosen.current = true;
    setSelected(w);
    lock(w);
  };

  const lock = (index = selected) => {
    const card = cards[index];
    if (!card) return;
    // Let go into darkness, then the reveal takes over.
    Animated.timing(fade, { toValue: 0, duration: 520, easing: Easing.in(Easing.quad), useNativeDriver: true })
      .start(() => onLock({
        ...card,
        players: everyone,
        fans: game.players.filter((_, i) => {
          const c = game.choices[i]?.[card.film.key];
          return c === 'yes' || c === 'love';
        }),
        everyone: game.players,
        picks: game.players.map((_, i) => {
          const c = game.choices[i]?.[card.film.key];
          return c === 'yes' || c === 'love';
        }),
      }));
  };

  if (!cards.length) {
    return (
      <View style={styles.center}>
        <SymbolView name="film.stack" size={48} tintColor={colors.textSecondary} />
        <Text style={[styles.h1, { textAlign: 'center', marginTop: space.lg }]}>No matches</Text>
        <Text style={[styles.lead, { textAlign: 'center' }]}>Nobody said yes this time.</Text>
        <Button title="Try Again" onPress={onAgain} style={{ alignSelf: 'stretch', marginTop: space.xxl }} />
      </View>
    );
  }

  const NUMBER_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const heading = matches === 1
    ? 'It’s a match'
    : matches > 1
      ? `Your final ${NUMBER_WORDS[matches] ?? matches}`
      : 'So close';
  return (
    <Animated.View style={{ flex: 1, opacity: fade }}>
      <AmbientGlow image={cards[selected]?.film.backdrop ?? cards[selected]?.film.poster} strength={0.55} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 56, paddingBottom: space.lg }}
        contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
        <Text style={[styles.h1, styles.resultsTitle]}>{heading}</Text>
        <Text style={[styles.lead, styles.resultsTitle]}>
          Ranked by votes. Tap to choose, tap again for details.
        </Text>
        <View style={{ marginTop: space.xl }}>
          <Leaderboard cards={cards} players={everyone} selected={selected}
            onSelect={(i) => { if (!rolling) setSelected(i); }}
            onOpen={(i) => setInfo(cards[i]?.film ?? null)} />
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <HoldPill label="Lock It In" hint="Press and hold" onComplete={() => lock()} />
        <View style={styles.footerRow}>
          {shufflePool.length > 1 ? (
            <Button title="Shuffle" icon="shuffle" variant="glass" onPress={shuffle} disabled={rolling} flex haptic="tap" />
          ) : null}
          <Button title="Start Over" variant="plain" onPress={onAgain} flex haptic="tap" />
        </View>
      </View>
      <DetailsSheet film={info} plot={info?.overview ?? null} onClose={() => setInfo(null)} />
      {reel ? (
        <SafeReel onFail={landed}>
          <ShuffleReel films={reelFilms} winner={reel.winner} onDone={landed} />
        </SafeReel>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.xl, backgroundColor: colors.background },
  close: { position: 'absolute', left: space.lg },
  h1: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  lead: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, marginTop: space.sm },
  swipeTop: { height: 74, justifyContent: 'center' },
  swipeTitle: { alignItems: 'center', gap: 2, paddingHorizontal: 56 },
  swipeName: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: colors.text },
  swipeCount: { fontSize: 13, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  undo: { position: 'absolute', right: 0, top: 2 },
  segments: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10, marginBottom: 8 },
  segment: { width: 34, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  segmentNow: { width: 52 },
  segmentFill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.text, transformOrigin: 'left' },
  resultsTitle: { textAlign: 'center', paddingHorizontal: space.xl },
  textButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 44, marginTop: space.md },
  textButtonLabel: { fontSize: 16, fontWeight: '600', color: colors.text },
  footer: { alignItems: 'center', paddingTop: space.sm, paddingHorizontal: space.xl, gap: space.md },
  footerRow: { flexDirection: 'row', alignSelf: 'stretch', gap: space.md },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  secondaryText: { fontSize: 16, color: colors.textSecondary },
});
