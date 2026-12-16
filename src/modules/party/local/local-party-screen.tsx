import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { colors, fonts, radius, space } from '@/constants/theme';
import { formatRuntime } from '@/lib/api';
import { useLog } from '@/lib/store';

import { SwipeDeck, type Choice, type DeckFilm } from '../swipe-deck';
import { buildLocalDeck, drawOne, imdbIdFor, shuffledFor } from './deck';
import { loadSettings, playerName, saveSettings, type LocalSettings } from './settings';
import { SetupFlow } from './setup-flow';

type Game = {
  deck: DeckFilm[];
  players: string[];
  /** Each player's own order of the deck. */
  orders: DeckFilm[][];
  /** choices[player][filmKey] */
  choices: Record<string, Choice>[];
};

type Phase =
  | { kind: 'setup' }
  | { kind: 'loading' }
  | { kind: 'handoff'; player: number }
  | { kind: 'swipe'; player: number }
  | { kind: 'results' }
  | { kind: 'reveal'; film: DeckFilm };

/** Pass-the-phone party: everyone swipes the same films on one phone, then the matches show up. */
export function LocalPartyScreen() {
  const { entries } = useLog();
  const [settings, setSettings] = useState<LocalSettings>(loadSettings);
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
  const [game, setGame] = useState<Game | null>(null);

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

  const close = () => {
    if (phase.kind === 'setup' || phase.kind === 'results') return router.back();
    Alert.alert('End This Party?', 'Everyone’s choices so far will be lost.', [
      { text: 'Keep Going', style: 'cancel' },
      { text: 'End Party', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  let body;
  if (phase.kind === 'setup') body = <SetupFlow settings={settings} update={update} onStart={start} />;
  else if (phase.kind === 'loading' || !game) body = <Loading />;
  else if (phase.kind === 'handoff') {
    body = (
      <Handoff
        name={game.players[phase.player]}
        first={phase.player === 0}
        previous={phase.player > 0 ? game.players[phase.player - 1] : null}
        count={game.deck.length}
        onReady={() => setPhase({ kind: 'swipe', player: phase.player })}
      />
    );
  } else if (phase.kind === 'swipe') {
    const p = phase.player;
    body = (
      <Swiping
        name={game.players[p]}
        order={game.orders[p]}
        choices={game.choices[p]}
        onChange={(choices) => setGame({ ...game, choices: game.choices.map((c, i) => (i === p ? choices : c)) })}
        allowLove={settings.loveSwipe}
        showPlot={settings.showPlot}
        onDone={() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setPhase(p + 1 < game.players.length ? { kind: 'handoff', player: p + 1 } : { kind: 'results' });
        }}
      />
    );
  } else if (phase.kind === 'reveal') {
    body = <Reveal film={phase.film} />;
  } else {
    body = (
      <Results
        game={game}
        onLock={(film) => setPhase({ kind: 'reveal', film })}
        onAgain={() => {
          setGame(null);
          setPhase({ kind: 'setup' });
        }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      {body}
      {phase.kind === 'setup' || phase.kind === 'reveal' ? null : <CloseButton onPress={close} />}
    </View>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable onPress={onPress} style={[styles.close, { top: insets.top + 6 }]} hitSlop={12}
      accessibilityRole="button" accessibilityLabel="Close">
      <Text style={styles.closeText}>✕</Text>
    </Pressable>
  );
}

function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accent} />
      <Text style={[styles.lead, { textAlign: 'center', marginTop: space.lg }]}>Finding films…</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Hand-off and swiping
// ---------------------------------------------------------------------------

function Handoff({ name, first, previous, count, onReady }: {
  name: string; first: boolean; previous: string | null; count: number; onReady: () => void;
}) {
  return (
    <View style={styles.center}>
      <LinearGradient colors={['#3A2A0E', colors.background]} style={StyleSheet.absoluteFill} />
      <SymbolView name={first ? 'hand.point.up.left.fill' : 'iphone.gen3.radiowaves.left.and.right'} size={56}
        tintColor={colors.accent} type="hierarchical" />
      <Text style={[styles.h1, { textAlign: 'center', marginTop: space.lg }]}>
        {first ? `${name}, you’re up` : `Pass to ${name}`}
      </Text>
      <Text style={[styles.lead, { textAlign: 'center', marginTop: space.md }]}>
        {first
          ? `Swipe right on films you’d watch tonight, and left on ones you wouldn’t. There are ${count}.`
          : `${previous ?? 'The last person'}’s choices stay private until the end.`}
      </Text>
      <Button title={first ? 'Start' : `I’m ${name}`} onPress={onReady} style={{ alignSelf: 'stretch', marginTop: space.xxl }} />
    </View>
  );
}

function Swiping({ name, order, choices, onChange, onDone, allowLove, showPlot }: {
  name: string;
  allowLove: boolean;
  showPlot: boolean;
  order: DeckFilm[];
  choices: Record<string, Choice>;
  onChange: (choices: Record<string, Choice>) => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [history, setHistory] = useState<string[]>([]);
  const remaining = order.filter((f) => !choices[f.key]);
  const done = order.length - remaining.length;

  const choose = (film: DeckFilm, choice: Choice) => {
    const next = { ...choices, [film.key]: choice };
    onChange(next);
    setHistory((h) => [...h, film.key]);
    if (Object.keys(next).length >= order.length) onDone();
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    const next = { ...choices };
    delete next[last];
    onChange(next);
    setHistory((h) => h.slice(0, -1));
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 6, paddingHorizontal: space.lg, paddingBottom: insets.bottom }}>
      <View style={styles.swipeTop}>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.swipeName}>{name}</Text>
          <Text style={styles.swipeCount}>{Math.min(done + 1, order.length)} of {order.length}</Text>
        </View>
        <Pressable onPress={undo} disabled={!history.length} style={[styles.undo, !history.length && { opacity: 0.35 }]}
          hitSlop={10} accessibilityRole="button" accessibilityLabel="Undo last swipe">
          <Text style={styles.undoText}>Undo</Text>
        </Pressable>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(done / order.length) * 100}%` }]} />
      </View>
      <SwipeDeck films={remaining} onChoose={choose} allowLove={allowLove} showPlot={showPlot} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

type Tally = { film: DeckFilm; yes: number; love: number; fans: string[] };

function tally(game: Game): Tally[] {
  return game.deck
    .map((film) => {
      let yes = 0;
      let love = 0;
      const fans: string[] = [];
      game.choices.forEach((c, i) => {
        const choice = c[film.key];
        if (choice === 'yes' || choice === 'love') {
          yes += 1;
          fans.push(game.players[i]);
        }
        if (choice === 'love') love += 1;
      });
      return { film, yes, love, fans };
    })
    .filter((t) => t.yes > 0)
    .sort((a, b) => b.yes - a.yes || b.love - a.love);
}

function Results({ game, onAgain, onLock }: { game: Game; onAgain: () => void; onLock: (film: DeckFilm) => void }) {
  const insets = useSafeAreaInsets();
  const all = tally(game);
  const everyone = game.players.length;
  const matches = all.filter((t) => t.yes === everyone);
  const list = matches.length ? matches : all.slice(0, 5);
  // The top match starts selected; tap another to change it.
  const [pick, setPick] = useState<string | null>(list[0]?.film.key ?? null);

  const pool = matches.length ? matches : list.filter((t) => t.yes === list[0]?.yes);
  const decide = () => {
    if (!pool.length) return;
    // Loved films get an extra ticket in the draw.
    const tickets = pool.flatMap((t) => Array.from({ length: 1 + t.love }, () => t.film.key));
    setPick(drawOne(tickets) ?? null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const picked = list.find((t) => t.film.key === pick);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: space.xl, paddingBottom: space.xl }}
        contentInsetAdjustmentBehavior="never">
        <Text style={styles.h1}>
          {matches.length === 1 ? 'It’s a match' : matches.length ? `${matches.length} matches` : 'No perfect match'}
        </Text>
        <Text style={styles.lead}>
          {matches.length === 1
            ? 'Everyone said yes to this one.'
            : matches.length
              ? 'Everyone said yes to these. Choose one, or let us choose for you.'
              : list.length
                ? 'Nothing got a yes from everyone, but these came close.'
                : 'Nothing got a yes this time. Try a few more genres.'}
        </Text>

        <View style={[styles.group, { marginTop: space.xl }]}>
          {list.map((t, i) => {
            const on = t.film.key === pick;
            return (
              <Pressable key={t.film.key} onPress={() => { Haptics.selectionAsync(); setPick(t.film.key); }}
                style={({ pressed }) => [styles.rankRow, i > 0 && styles.rowBorder, pressed && { opacity: 0.7 }]}
                accessibilityRole="radio" accessibilityState={{ selected: on }}>
                <View style={styles.thumb}>
                  {t.film.poster ? <Image source={t.film.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rankTitle} numberOfLines={2}>{t.film.title}</Text>
                  <Text style={styles.hint} numberOfLines={1}>
                    {[
                      matches.length ? t.film.year : `${t.yes} of ${everyone} · ${t.fans.join(', ')}`,
                      t.love ? `${t.love} ♥` : null,
                      t.film.wildcard ? 'Wildcard' : null,
                    ].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <SymbolView name={on ? 'checkmark.circle.fill' : 'circle'} size={24}
                  tintColor={on ? colors.accent : colors.textTertiary} />
              </Pressable>
            );
          })}
        </View>

        {pool.length > 1 ? (
          <Pressable onPress={decide} style={styles.textButton} accessibilityRole="button">
            <SymbolView name="dice.fill" size={17} tintColor={colors.accent} />
            <Text style={styles.textButtonLabel}>Choose for Us</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        {picked ? (
          <Pressable onPress={() => onLock(picked.film)} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}
            accessibilityRole="button">
            <SymbolView name="lock.fill" size={16} tintColor={colors.onAccent} />
            <Text style={styles.primaryText}>Lock It In</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={onAgain} style={styles.secondary} accessibilityRole="button">
          <Text style={styles.secondaryText}>Start Over</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * The final reveal: the screen goes dark, the film's artwork slowly fades up and settles,
 * then the title arrives. There's no way back to the list, so the choice is made.
 */
function Reveal({ film }: { film: DeckFilm }) {
  const insets = useSafeAreaInsets();
  const [t] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    Animated.timing(t, { toValue: 1, duration: 3200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const timer = setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 1300);
    return () => clearTimeout(timer);
  }, [t]);

  const artOpacity = t.interpolate({ inputRange: [0, 0.45], outputRange: [0, 1], extrapolate: 'clamp' });
  const artScale = t.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1.04] });
  const fadeUp = (from: number, to: number) => ({
    opacity: t.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ translateY: t.interpolate({ inputRange: [from, to], outputRange: [16, 0], extrapolate: 'clamp' }) }],
  });

  const open = async () => {
    const id = await imdbIdFor(film);
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
    else Alert.alert('Details Unavailable', 'This film’s details couldn’t be found.');
  };

  const meta = [film.year, film.genres.slice(0, 2).join(', '), formatRuntime(film.runtimeMinutes ?? null)].filter(Boolean).join(' · ');
  return (
    <View style={styles.reveal}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: artOpacity, transform: [{ scale: artScale }] }]}>
        {film.poster || film.backdrop ? (
          <Image source={film.poster ?? film.backdrop} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : null}
      </Animated.View>
      <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.85)', '#000']}
        locations={[0, 0.3, 0.7, 1]} style={StyleSheet.absoluteFill} />
      <View style={[styles.revealBody, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Animated.View style={fadeUp(0.3, 0.5)}>
          <View style={styles.lockRow}>
            <SymbolView name="lock.fill" size={12} tintColor={colors.accent} />
            <Text style={styles.eyebrow}>TONIGHT’S FILM</Text>
          </View>
        </Animated.View>
        <Animated.Text style={[styles.revealTitle, fadeUp(0.38, 0.62)]}>{film.title}</Animated.Text>
        {meta ? <Animated.Text style={[styles.revealMeta, fadeUp(0.45, 0.7)]}>{meta}</Animated.Text> : null}
        <Animated.View style={[{ gap: space.sm, marginTop: space.xl }, fadeUp(0.6, 0.85)]}>
          <Button title="View Details" onPress={open} />
          <Button title="Done" variant="secondary" onPress={() => router.back()} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  group: { backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden' },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(84,84,88,0.65)' },
  textButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, marginTop: space.md },
  textButtonLabel: { fontSize: 17, color: colors.accent },
  footer: { paddingHorizontal: space.xl, paddingTop: space.sm, gap: 2 },
  primary: {
    flexDirection: 'row', gap: 8, height: 52, borderRadius: 14, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
  },
  primaryText: { fontSize: 17, fontWeight: '600', color: colors.onAccent },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 17, color: colors.accent },
  reveal: { flex: 1, backgroundColor: '#000', justifyContent: 'flex-end' },
  revealBody: { paddingHorizontal: space.xl, gap: 6 },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  revealTitle: { fontFamily: fonts.serif, fontSize: 48, lineHeight: 52, color: '#fff' },
  revealMeta: { fontSize: 15, color: '#D1D1D6' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.xl },
  close: {
    position: 'absolute', left: space.lg, width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(42,42,46,0.85)', alignItems: 'center', justifyContent: 'center',
  },
  closeText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3, color: colors.accent },
  h1: { fontFamily: fonts.serif, fontSize: 38, lineHeight: 42, color: colors.text, marginTop: 4 },
  lead: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, marginTop: space.sm },
  section: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: space.xxl },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sizeValue: { fontSize: 22, fontWeight: '800', color: colors.accent },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, marginTop: space.md, gap: space.sm },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.accent, fontWeight: '800' },
  playerInput: { flex: 1, height: 44, fontSize: 17, color: colors.text },
  remove: { fontSize: 26, color: colors.textTertiary, paddingHorizontal: 6 },
  addPlayer: { paddingVertical: space.sm },
  addPlayerText: { color: colors.accent, fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  hintInline: { fontSize: 14, color: colors.textSecondary },
  clear: { fontSize: 14, color: colors.accent, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.accent },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  switchTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 2 },
  swipeTop: { flexDirection: 'row', alignItems: 'center', height: 44, paddingLeft: 44 },
  swipeName: { fontSize: 16, fontWeight: '700', color: colors.text },
  swipeCount: { fontSize: 12, color: colors.textSecondary },
  undo: { width: 72, alignItems: 'flex-end' },
  undoText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  progressTrack: { height: 3, borderRadius: 2, backgroundColor: colors.surfaceRaised, marginVertical: space.md, overflow: 'hidden' },
  progressFill: { height: 3, backgroundColor: colors.accent },
  pickCard: { height: 200, borderRadius: radius.lg, overflow: 'hidden', marginTop: space.xl, padding: space.lg, justifyContent: 'flex-end', backgroundColor: colors.surface, gap: 2 },
  pickTitle: { fontFamily: fonts.serif, fontSize: 32, lineHeight: 36, color: colors.text },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10, paddingHorizontal: space.md },
  rankPicked: { borderWidth: 1, borderColor: colors.accent },
  rank: { width: 22, fontSize: 18, fontWeight: '800', color: colors.accent, textAlign: 'center' },
  thumb: { width: 44, height: 66, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  rankTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  loves: { fontSize: 14, fontWeight: '700', color: colors.accent },
});
