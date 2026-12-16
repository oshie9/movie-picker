import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, usePreventRemove, useNavigation } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { colors, space } from '@/constants/theme';
import { useLog } from '@/lib/store';

import { SwipeDeck, type Choice, type DeckFilm } from '../swipe-deck';
import { buildLocalDeck, drawOne, shuffledFor } from './deck';
import { FinalThree, FinalThreeBackground, type FinalCard } from './final-three';
import { HoldButton } from './hold-button';
import { Ambient } from './ambient';
import { MatchPill, type MatchEvent } from './match-pill';
import { Reveal, type Winner } from './reveal';
import { clearSession, loadSession, saveSession, swipesSoFar, type Game } from './session';
import { loadSettings, playerName, saveSettings, type LocalSettings } from './settings';
import { SetupFlow } from './setup-flow';

type Phase =
  | { kind: 'setup' }
  | { kind: 'loading' }
  | { kind: 'handoff'; player: number }
  | { kind: 'swipe'; player: number }
  | { kind: 'results' }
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
  const navigation = useNavigation();

  // Second lock, in case iOS starts a back swipe anyway: React Navigation cancels the pop natively
  // and asks first. The ✕ goes through the same path.
  const inParty = phase.kind !== 'setup' && phase.kind !== 'reveal';
  usePreventRemove(inParty, ({ data }) => {
    Alert.alert('End This Party?', 'Everyone’s choices will be lost.', [
      { text: 'Keep Going', style: 'cancel' },
      { text: 'End Party', style: 'destructive', onPress: () => { clearSession(); navigation.dispatch(data.action); } },
    ]);
  });

  // A party left unfinished? Offer to carry on.
  useEffect(() => {
    const saved = loadSession(Date.now());
    if (!saved) return;
    const n = swipesSoFar(saved.game);
    Alert.alert(
      'Continue Your Party?',
      `${saved.game.players.join(', ')} · ${n} ${n === 1 ? 'swipe' : 'swipes'} so far`,
      [
        { text: 'Start New', style: 'destructive', onPress: clearSession },
        { text: 'Continue', style: 'cancel', onPress: () => { setGame(saved.game); setPhase(saved.phase); } },
      ],
    );
  }, []);

  // Save after every change.
  useEffect(() => {
    if (!game) return;
    if (phase.kind === 'handoff' || phase.kind === 'swipe' || phase.kind === 'results') saveSession(game, phase, Date.now());
  }, [game, phase]);

  const update = (patch: Partial<LocalSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
  };

  const start = async () => {
    setPhase({ kind: 'loading' });
    try {
      const deck = await buildLocalDeck(entries, settings);
      if (deck.length < 2) {
        Alert.alert('Not Enough Films', 'Try choosing more genres or including rewatches.');
        setPhase({ kind: 'setup' });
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

  // While a party is on, usePreventRemove above turns this into "End This Party?".
  const close = () => router.back();

  let body;
  if (phase.kind === 'setup') body = <SetupFlow settings={settings} update={update} onStart={start} />;
  else if (phase.kind === 'reveal') body = <Reveal winner={phase.winner} />;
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
        onDone={() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setPhase(p + 1 < game.players.length ? { kind: 'handoff', player: p + 1 } : { kind: 'results' });
        }}
      />
    );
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

/** A small frosted circle with an SF Symbol, like the controls over Apple TV artwork. */
function GlassIcon({ symbol, label, onPress, disabled, style }: {
  symbol: SFSymbol; label: string; onPress: () => void; disabled?: boolean; style?: object;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={12} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [styles.glassIcon, style, disabled && { opacity: 0.35 }, pressed && { transform: [{ scale: 0.92 }] }]}>
      <BlurView intensity={40} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
      <SymbolView name={symbol} size={15} weight="semibold" tintColor={colors.text} />
    </Pressable>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return <GlassIcon symbol="xmark" label="End party" onPress={onPress} style={[styles.close, { top: insets.top + 6 }]} />;
}

function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.text} />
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

function Swiping({ name, player, players, order, choices, isMatch, onPick, onDone, allowLove }: {
  name: string;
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
    Haptics.selectionAsync();
    onPick(last, null);
    setHistory((h) => h.slice(0, -1));
  };

  return (
    <View style={{ flex: 1 }}>
      <Ambient film={remaining[0]} />
      <View style={{ flex: 1, paddingTop: insets.top + 4, paddingHorizontal: space.lg, paddingBottom: Math.max(insets.bottom, 12) }}>
        <View style={styles.swipeTop}>
          <View style={styles.swipeTitle}>
            <SymbolView name="person.2" size={22} weight="light" tintColor={colors.text} />
            <Text style={styles.swipeName} numberOfLines={1}>{name}</Text>
            <Text style={styles.swipeCount}>
              {players > 1 ? `Player ${player + 1} of ${players}  ·  ` : ''}{Math.min(done + 1, order.length)} of {order.length}
            </Text>
          </View>
          <GlassIcon symbol="arrow.uturn.backward" label="Undo last swipe" onPress={undo} disabled={!history.length}
            style={styles.undo} />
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
  // Every film everyone said yes to; if there's none, the three that came closest.
  const [cards] = useState(() => {
    const all = tally(game);
    const perfect = all.filter((t) => t.yes === everyone);
    return perfect.length ? perfect : all.slice(0, 3);
  });
  const matches = cards.filter((t) => t.yes === everyone).length;
  const [selected, setSelected] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** "Choose for us": the passes shuffle, slowing down like a roulette wheel, then land. */
  const decide = () => {
    if (rolling || cards.length < 2) return;
    const tickets = cards.flatMap((t, i) => Array.from({ length: 1 + t.love + (t.yes === everyone ? 1 : 0) }, () => i));
    const landing = drawOne(tickets) ?? 0;
    const steps = 7 + ((landing - selected + cards.length * 3) % cards.length);
    setRolling(true);
    let t = 0;
    for (let k = 1; k <= steps; k++) {
      t += 90 + k * k * 6;
      timers.current.push(setTimeout(() => {
        setSelected((selected + k) % cards.length);
        if (k === steps) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setRolling(false);
        } else Haptics.selectionAsync();
      }, t));
    }
  };

  const lock = () => {
    const card = cards[selected];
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
      <FinalThreeBackground cards={cards} selected={selected} />
      <View style={{ flex: 1, paddingTop: insets.top + 56 }}>
        <Text style={[styles.h1, styles.resultsTitle]}>{heading}</Text>
        {!matches ? <Text style={[styles.lead, styles.resultsTitle]}>Nobody agreed on everything. These came closest.</Text> : null}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: space.xl, paddingBottom: space.lg }}
          contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
          <FinalThree cards={cards} players={everyone} selected={selected} onSelect={(i) => !rolling && setSelected(i)} />
          {cards.length > 1 ? (
            <Pressable onPress={decide} disabled={rolling} style={styles.textButton} accessibilityRole="button">
              <SymbolView name="dice.fill" size={16} tintColor={colors.text} />
              <Text style={styles.textButtonLabel}>Choose for Us</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <HoldButton label="Hold to Lock In" onComplete={lock} />
        <Pressable onPress={onAgain} style={styles.secondary} accessibilityRole="button">
          <Text style={styles.secondaryText}>Start Over</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.xl, backgroundColor: colors.background },
  glassIcon: {
    width: 36, height: 36, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)',
  },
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
  footer: { alignItems: 'center', paddingTop: space.sm, gap: 4 },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  secondaryText: { fontSize: 16, color: colors.textSecondary },
});
