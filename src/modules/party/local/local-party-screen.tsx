import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { colors, fonts, radius, space } from '@/constants/theme';
import { useLog } from '@/lib/store';

import { SwipeDeck, type Choice, type DeckFilm } from '../swipe-deck';
import { buildLocalDeck, drawOne, GENRES, imdbIdFor, shuffledFor } from './deck';
import { loadSettings, playerName, saveSettings, type LocalSettings } from './settings';

const MAX_PLAYERS = 8;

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
  | { kind: 'results' };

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
        Alert.alert('Not enough films', 'Try fewer genres, turn on rewatches, or check your connection.');
        setPhase({ kind: 'setup' });
        return;
      }
      const players = settings.players.map((_, i) => playerName(settings.players, i));
      setGame({ deck, players, orders: players.map(() => shuffledFor(deck)), choices: players.map(() => ({})) });
      setPhase({ kind: 'handoff', player: 0 });
    } catch {
      Alert.alert('Could not build the deck', 'Check your connection and try again.');
      setPhase({ kind: 'setup' });
    }
  };

  const close = () => {
    if (phase.kind === 'setup' || phase.kind === 'results') return router.back();
    Alert.alert('Stop this party?', 'The picks so far will be lost.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Stop', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  let body;
  if (phase.kind === 'setup') body = <Setup settings={settings} update={update} onStart={start} />;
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
    body = (
      <Swiping
        name={game.players[p]}
        order={game.orders[p]}
        choices={game.choices[p]}
        onChange={(choices) => setGame({ ...game, choices: game.choices.map((c, i) => (i === p ? choices : c)) })}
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
      <CloseButton onPress={close} />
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

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function Setup({ settings, update, onStart }: {
  settings: LocalSettings; update: (patch: Partial<LocalSettings>) => void; onStart: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { players, size, genres, includeRewatches } = settings;

  const setPlayer = (i: number, name: string) => update({ players: players.map((p, j) => (j === i ? name : p)) });
  const toggleGenre = (name: string) =>
    update({ genres: genres.includes(name) ? genres.filter((g) => g !== name) : [...genres, name] });

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: space.xl, paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never">
        <Text style={styles.eyebrow}>PASS THE PHONE</Text>
        <Text style={styles.h1}>Pick a film together</Text>
        <Text style={styles.lead}>
          Everyone swipes the same films on this phone, one after another. Right is yes, left is no, up is love it.
          Films everyone says yes to are your matches.
        </Text>

        <Text style={styles.section}>Who’s playing</Text>
        <View style={styles.card}>
          {players.map((p, i) => (
            <View key={i} style={styles.playerRow}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{i + 1}</Text></View>
              <TextInput
                value={p}
                onChangeText={(t) => setPlayer(i, t)}
                placeholder={`Player ${i + 1}`}
                placeholderTextColor={colors.textTertiary}
                style={styles.playerInput}
                autoCapitalize="words"
                maxLength={20}
                returnKeyType="done"
                accessibilityLabel={`Player ${i + 1} name`}
              />
              {players.length > 2 ? (
                <Pressable onPress={() => update({ players: players.filter((_, j) => j !== i) })} hitSlop={10}
                  accessibilityRole="button" accessibilityLabel={`Remove player ${i + 1}`}>
                  <Text style={styles.remove}>−</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          {players.length < MAX_PLAYERS ? (
            <Pressable onPress={() => update({ players: [...players, ''] })} style={styles.addPlayer} accessibilityRole="button">
              <Text style={styles.addPlayerText}>+ Add player</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.section}>How many films</Text>
          <Text style={styles.sizeValue}>{size}</Text>
        </View>
        <View style={styles.card}>
          <Slider
            value={size}
            minimumValue={10}
            maximumValue={50}
            step={5}
            onValueChange={(v) => update({ size: Math.round(v) })}
            minimumTrackTintColor={colors.accent}
            maximumTrackTintColor={colors.surfaceRaised}
            accessibilityLabel="Number of films"
          />
          <Text style={styles.hint}>About {Math.max(1, Math.round((size * 4) / 60))} min per person.</Text>
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.section}>Genres</Text>
          {genres.length ? (
            <Pressable onPress={() => update({ genres: [] })} hitSlop={8} accessibilityRole="button">
              <Text style={styles.clear}>Any genre</Text>
            </Pressable>
          ) : <Text style={styles.hintInline}>Any genre</Text>}
        </View>
        <View style={styles.chips}>
          {GENRES.map((g) => {
            const on = genres.includes(g.name);
            return (
              <Pressable key={g.id} onPress={() => toggleGenre(g.name)} style={[styles.chip, on && styles.chipOn]}
                accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Text style={[styles.chipText, on && { color: colors.onAccent }]}>{g.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.card, styles.switchRow, { marginTop: space.xl }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>Include rewatches</Text>
            <Text style={styles.hint}>Off: only films you haven’t logged as watched. On: your top-rated films can come up too.</Text>
          </View>
          <Switch value={includeRewatches} onValueChange={(v) => update({ includeRewatches: v })}
            trackColor={{ true: colors.accent }} accessibilityLabel="Include rewatches" />
        </View>

        <Button title="Start" onPress={onStart} style={{ marginTop: space.xl }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accent} />
      <Text style={[styles.lead, { textAlign: 'center', marginTop: space.lg }]}>Shuffling the deck…</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Hand-off and swiping
// ---------------------------------------------------------------------------

function Handoff({ name, first, count, onReady }: { name: string; first: boolean; count: number; onReady: () => void }) {
  return (
    <View style={styles.center}>
      <LinearGradient colors={['#3A2A0E', colors.background]} style={StyleSheet.absoluteFill} />
      <Text style={styles.eyebrow}>{first ? 'FIRST UP' : 'PASS THE PHONE'}</Text>
      <Text style={[styles.h1, { textAlign: 'center', marginTop: space.sm }]}>{first ? name : `Hand it to ${name}`}</Text>
      <Text style={[styles.lead, { textAlign: 'center', marginTop: space.md }]}>
        {count} films. Swipe right for yes, left for no, up if you’d love to watch it.
        {first ? '' : ' The last person’s picks stay hidden.'}
      </Text>
      <Button title={`I’m ${name}, let’s go`} onPress={onReady} style={{ alignSelf: 'stretch', marginTop: space.xxl }} />
    </View>
  );
}

function Swiping({ name, order, choices, onChange, onDone }: {
  name: string;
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
          <Text style={styles.undoText}>↺ Undo</Text>
        </Pressable>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(done / order.length) * 100}%` }]} />
      </View>
      <SwipeDeck films={remaining} onChoose={choose} allowLove />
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

function Results({ game, onAgain }: { game: Game; onAgain: () => void }) {
  const insets = useSafeAreaInsets();
  const all = tally(game);
  const everyone = game.players.length;
  const matches = all.filter((t) => t.yes === everyone);
  const closest = matches.length ? [] : all.slice(0, 5);
  const [pick, setPick] = useState<string | null>(null);

  const pool = matches.length ? matches : closest.filter((t) => t.yes === closest[0]?.yes);
  const decide = () => {
    if (!pool.length) return;
    // Loved films get an extra ticket in the draw.
    const tickets = pool.flatMap((t) => Array.from({ length: 1 + t.love }, () => t.film.key));
    setPick(drawOne(tickets) ?? null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const open = async (film: DeckFilm) => {
    const id = await imdbIdFor(film);
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
    else Alert.alert('No details yet', 'Could not find this film’s details.');
  };

  const picked = pick ? all.find((t) => t.film.key === pick) : undefined;
  const list = matches.length ? matches : closest;

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: space.xl, paddingBottom: insets.bottom + 40 }}
      contentInsetAdjustmentBehavior="never">
      <Text style={styles.eyebrow}>RESULTS</Text>
      <Text style={styles.h1}>
        {matches.length === 1 ? 'You have a match' : matches.length ? `${matches.length} matches` : 'No perfect match'}
      </Text>
      <Text style={styles.lead}>
        {matches.length
          ? `Films all ${everyone} of you said yes to. Loved ones come first.`
          : all.length
            ? 'Nothing got a yes from everyone. These came closest.'
            : 'Nobody said yes to anything. Try different genres or a bigger deck.'}
      </Text>

      {picked ? (
        <Pressable onPress={() => open(picked.film)} style={styles.pickCard} accessibilityRole="button">
          {picked.film.backdrop || picked.film.poster ? (
            <Image source={picked.film.backdrop ?? picked.film.poster} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : null}
          <LinearGradient colors={['rgba(11,11,13,0)', 'rgba(11,11,13,0.9)']} style={StyleSheet.absoluteFill} />
          <Text style={styles.eyebrow}>TONIGHT’S FILM</Text>
          <Text style={styles.pickTitle}>{picked.film.title}</Text>
          <Text style={styles.hint}>Tap for details</Text>
        </Pressable>
      ) : null}

      <View style={{ gap: space.sm, marginTop: space.lg }}>
        {list.map((t, i) => (
          <Pressable key={t.film.key} onPress={() => open(t.film)}
            style={({ pressed }) => [styles.card, styles.rankRow, t.film.key === pick && styles.rankPicked, pressed && { opacity: 0.7 }]}
            accessibilityRole="button">
            <Text style={styles.rank}>{i + 1}</Text>
            <View style={styles.thumb}>
              {t.film.poster ? <Image source={t.film.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rankTitle} numberOfLines={2}>{t.film.title}</Text>
              <Text style={styles.hint} numberOfLines={1}>
                {matches.length ? t.film.year : `${t.yes} of ${everyone} · ${t.fans.join(', ')}`}
              </Text>
            </View>
            {t.love ? <Text style={styles.loves}>★ {t.love}</Text> : null}
          </Pressable>
        ))}
      </View>

      {pool.length > 1 ? (
        <Button title={pick ? 'Pick again' : 'Decide for us'} onPress={decide} style={{ marginTop: space.xl }} />
      ) : null}
      <Button title="New party" variant="secondary" onPress={onAgain} style={{ marginTop: space.sm }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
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
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, marginTop: 0 },
  rankPicked: { borderWidth: 1, borderColor: colors.accent },
  rank: { width: 22, fontSize: 18, fontWeight: '800', color: colors.accent, textAlign: 'center' },
  thumb: { width: 44, height: 66, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  rankTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  loves: { fontSize: 14, fontWeight: '700', color: colors.accent },
});
