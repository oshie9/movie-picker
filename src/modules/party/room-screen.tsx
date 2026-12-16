import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { StretchyHeader, useStretchyScroll } from '@/components/stretchy-header';
import { SwipeDeck, type DeckFilm } from './swipe-deck';
import { colors, radius, space } from '@/constants/theme';
import { useAccount } from '@/lib/account';
import {
  DECK_SIZE, leaveParty, markFinished, setCountsHistory, setMode, shortlist, startParty, useLiveParty, vote,
  type PartyState,
} from '@/lib/party';
import type { PartyFilm } from '@/lib/social-types';
import { errorText, supabase } from '@/lib/supabase';

export function PartyRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAccount();
  const { state, error } = useLiveParty(id);

  const title = state ? `Party ${state.party.code}` : 'Party';
  let body;
  if (!profile) body = <Centered text="Set your name on the Party tab first." />;
  else if (!state) body = error ? <Centered text={error} /> : <ActivityIndicator color={colors.accent} style={{ marginTop: 60 }} />;
  else if (state.party.status === 'lobby') body = <Lobby state={state} me={profile.id} />;
  else body = <Playing state={state} me={profile.id} />;

  // The lobby and the match screen run artwork up under a see-through header.
  const immersive = !!state && (state.party.status === 'lobby' || !!state.party.winner_imdb_id);
  // Mid-swipe, an edge swipe must not pop the room. Your votes are saved online either way.
  const swiping = !!state && state.party.status === 'swiping' && !state.party.winner_imdb_id;
  const navigation = useNavigation();
  usePreventRemove(swiping, ({ data }) => {
    Alert.alert('Leave This Party?', 'Your swipes are saved. You can come back from the Party tab.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={immersive
          ? { title: '', headerTransparent: true, headerStyle: { backgroundColor: 'transparent' } }
          : { title, headerTransparent: false, headerStyle: { backgroundColor: colors.background }, gestureEnabled: !swiping, fullScreenGestureEnabled: false }}
      />
      {body}
    </View>
  );
}

function Centered({ text }: { text: string }) {
  return <Text style={[styles.muted, { marginTop: 60, paddingHorizontal: space.xl }]}>{text}</Text>;
}

const nameOf = (state: PartyState, userId: string) =>
  state.members.find((m) => m.user_id === userId)?.profiles?.name ?? 'Someone';

// ---------------------------------------------------------------------------
// Lobby
// ---------------------------------------------------------------------------

function Lobby({ state, me }: { state: PartyState; me: string }) {
  const { party, members } = state;
  const isHost = party.host_id === me;
  const [busy, setBusy] = useState(false);
  const { scrollY, scrollProps } = useStretchyScroll();

  const act = (task: () => Promise<void>) => task().catch((e) => Alert.alert('Something went wrong', errorText(e)));

  const start = async () => {
    setBusy(true);
    try {
      await startParty(party, members);
    } catch (e) {
      Alert.alert('Could not start', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = () =>
    Alert.alert(isHost ? 'End this party?' : 'Leave this party?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: isHost ? 'End party' : 'Leave', style: 'destructive',
        onPress: () => act(async () => {
          if (isHost && supabase) {
            const { error } = await supabase.from('parties').delete().eq('id', party.id);
            if (error) throw error;
          } else {
            await leaveParty(party.id, me);
          }
          router.back();
        }),
      },
    ]);

  return (
    <Animated.ScrollView contentContainerStyle={{ paddingBottom: 48 }} {...scrollProps}>
      <StretchyHeader scrollY={scrollY} height={300}>
        <View style={{ alignItems: 'center', paddingBottom: space.sm }}>
          <Text style={styles.label}>PARTY CODE</Text>
          <Text style={styles.code} selectable>{party.code}</Text>
          <Text style={styles.cardText}>Friends join from the Party tab with this code.</Text>
        </View>
      </StretchyHeader>
      <View style={styles.pad}>
      <Button title="Share code" variant="secondary" style={{ marginTop: space.lg }}
        onPress={() => Share.share({ message: `Join my Movie Picker party! Open the Party tab and enter code ${party.code}` })} />

      <Text style={styles.section}>Which films can come up?</Text>
      {isHost ? (
        <>
          <ModeOption
            selected={party.mode === 'unseen'}
            title="Nobody has seen it"
            text="Skip anything that anyone here has already watched."
            onPress={() => act(() => setMode(party.id, 'unseen'))}
          />
          <ModeOption
            selected={party.mode === 'custom'}
            title="Choose whose history counts"
            text="Switch someone off and films they’ve seen can still come up. Handy for whoever has seen everything."
            onPress={() => act(() => setMode(party.id, 'custom'))}
          />
        </>
      ) : (
        <Text style={styles.cardText}>
          {party.mode === 'unseen'
            ? 'Nobody has seen it: films anyone here has watched are skipped.'
            : 'The host is choosing whose watch history counts.'}
        </Text>
      )}

      <Text style={styles.section}>Who’s here ({members.length})</Text>
      <View style={[styles.card, { paddingVertical: space.xs, gap: 0 }]}>
        {members.map((m, i) => (
          <View key={m.user_id} style={[styles.member, i > 0 && styles.memberBorder]}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{(m.profiles?.name ?? '?').slice(0, 1).toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.memberName}>{m.profiles?.name ?? 'Someone'}{m.user_id === me ? ' (you)' : ''}</Text>
              <Text style={styles.memberSub}>
                {m.user_id === party.host_id ? 'Host · ' : ''}{m.counts_history ? 'Seen films are skipped' : 'Seen films can come up'}
              </Text>
            </View>
            {isHost && party.mode === 'custom' ? (
              <Switch
                value={m.counts_history}
                onValueChange={(v) => act(() => setCountsHistory(party.id, m.user_id, v))}
                trackColor={{ true: colors.accent }}
                accessibilityLabel={`Skip films ${m.profiles?.name ?? 'they'} has seen`}
              />
            ) : null}
          </View>
        ))}
      </View>

      {isHost ? (
        <>
          <Button title={`Start swiping (${DECK_SIZE} films)`} onPress={start} busy={busy} style={{ marginTop: space.xl }} />
          <Text style={[styles.cardText, { textAlign: 'center', marginTop: space.sm }]}>
            Wait until everyone has joined. Nobody can join once swiping starts.
          </Text>
        </>
      ) : (
        <Text style={[styles.muted, { marginTop: space.xl }]}>Waiting for {nameOf(state, party.host_id)} to start…</Text>
      )}

      <Pressable onPress={leave} style={{ alignItems: 'center', marginTop: space.xxl }} accessibilityRole="button">
        <Text style={styles.danger}>{isHost ? 'End party' : 'Leave party'}</Text>
      </Pressable>
      </View>
    </Animated.ScrollView>
  );
}

function ModeOption({ selected, title, text, onPress }: { selected: boolean; title: string; text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.card, styles.mode, selected && styles.modeOn]}
      accessibilityRole="radio" accessibilityState={{ selected }}>
      <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.modeTitle}>{title}</Text>
        <Text style={styles.cardText}>{text}</Text>
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Swiping and results
// ---------------------------------------------------------------------------

function Playing({ state, me }: { state: PartyState; me: string }) {
  const { party, members, films, votes } = state;
  const insets = useSafeAreaInsets();
  const [mine, setMine] = useState<Set<string>>(() => new Set());
  const finishSent = useRef(false);

  const voted = new Set([...mine, ...votes.filter((v) => v.user_id === me).map((v) => v.imdb_id)]);
  const remaining = films.filter((f) => !voted.has(f.imdb_id));
  const meFinished = members.find((m) => m.user_id === me)?.finished ?? false;
  const done = party.status === 'done';

  useEffect(() => {
    if (!done && films.length && !remaining.length && !meFinished && !finishSent.current) {
      finishSent.current = true;
      markFinished(party.id, me).catch(() => { finishSent.current = false; });
    }
  }, [done, films.length, remaining.length, meFinished, party.id, me]);

  const winner = party.winner_imdb_id ? films.find((f) => f.imdb_id === party.winner_imdb_id) : undefined;
  useEffect(() => {
    if (winner) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [winner]);

  if (winner) return <Winner film={winner} count={members.length} />;

  const allFinished = members.every((m) => m.finished || (m.user_id === me && !remaining.length));
  if (done || (!remaining.length && allFinished)) return <Shortlist state={state} me={me} />;

  if (!remaining.length) {
    const waitingOn = members.filter((m) => !m.finished && m.user_id !== me).map((m) => m.profiles?.name ?? 'Someone');
    return (
      <View style={[styles.pad, { alignItems: 'center', paddingTop: 80 }]}>
        <ActivityIndicator color={colors.accent} />
        <Text style={[styles.bigTitle, { textAlign: 'center', marginTop: space.xl }]}>No match yet</Text>
        <Text style={[styles.muted, { marginTop: space.sm }]}>
          Waiting for {waitingOn.join(', ') || 'everyone'} to finish swiping. If you all like the same film, it wins straight away.
        </Text>
      </View>
    );
  }

  const onChoose = (card: DeckFilm, choice: 'no' | 'yes' | 'love') => {
    const film = remaining.find((f) => f.imdb_id === card.key);
    if (film) onVote(film, choice !== 'no');
  };
  const cards: DeckFilm[] = remaining.map((f) => ({
    key: f.imdb_id, imdbID: f.imdb_id, title: f.title, year: f.year, poster: f.poster, backdrop: f.backdrop,
    genres: f.genres, runtimeMinutes: f.runtime_minutes, reason: f.reason,
  }));

  function onVote(film: PartyFilm, liked: boolean) {
    setMine((prev) => new Set(prev).add(film.imdb_id));
    // If the save fails (say the party just matched), the card comes back on the next refresh.
    vote(party.id, me, film.imdb_id, liked).catch(() =>
      setMine((prev) => {
        const next = new Set(prev);
        next.delete(film.imdb_id);
        return next;
      }),
    );
  };

  const others = members.filter((m) => m.user_id !== me);
  return (
    <View style={{ flex: 1, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: insets.bottom }}>
      <View style={styles.progressRow}>
        <Text style={styles.progressText}>{films.length - remaining.length + 1} of {films.length}</Text>
        <Text style={styles.progressText} numberOfLines={1}>
          {others.length ? others.map((m) => {
            const n = votes.filter((v) => v.user_id === m.user_id).length;
            return `${m.profiles?.name ?? 'Someone'} ${n}/${films.length}`;
          }).join(' · ') : 'Just you'}
        </Text>
      </View>
      <SwipeDeck films={cards} onChoose={onChoose} />
    </View>
  );
}

function Winner({ film, count }: { film: PartyFilm; count: number }) {
  const { scrollY, scrollProps } = useStretchyScroll();
  return (
    <Animated.ScrollView contentContainerStyle={{ paddingBottom: 48 }} {...scrollProps}>
      <StretchyHeader scrollY={scrollY} height={460} image={film.backdrop ?? film.poster}>
        <View style={{ paddingHorizontal: space.xl, gap: 4 }}>
          <Text style={styles.label}>{count > 1 ? 'IT’S A MATCH' : 'TONIGHT’S PICK'}</Text>
          <Text style={styles.winnerTitle}>{film.title}</Text>
          <Text style={styles.winnerMeta}>{[film.year, film.genres.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</Text>
        </View>
      </StretchyHeader>
      <View style={styles.pad}>
      <Text style={[styles.cardText, { marginTop: space.md, fontSize: 16 }]}>
        {count > 1 ? `All ${count} of you want to watch this. Enjoy the film!` : 'Enjoy the film!'}
      </Text>
      <Button title="See film details" style={{ alignSelf: 'stretch', marginTop: space.xl }}
        onPress={() => router.push({ pathname: '/film/[id]', params: { id: film.imdb_id } })} />
      <Button title="Done" variant="secondary" style={{ alignSelf: 'stretch', marginTop: space.sm }} onPress={() => router.back()} />
      </View>
    </Animated.ScrollView>
  );
}

function Shortlist({ state, me }: { state: PartyState; me: string }) {
  const { party, members, films, votes } = state;
  const ranked = shortlist(films, votes);
  const isHost = party.host_id === me;

  const pick = (film: PartyFilm) =>
    supabase?.from('parties').update({ winner_imdb_id: film.imdb_id, status: 'done' }).eq('id', party.id)
      .then(({ error }) => error && Alert.alert('Could not pick', errorText(error)));

  return (
    <ScrollView contentContainerStyle={styles.pad} contentInsetAdjustmentBehavior="automatic">
      <Text style={styles.bigTitle}>No perfect match</Text>
      <Text style={[styles.cardText, { marginTop: space.xs }]}>
        {ranked.length
          ? `Here are the films most of you liked.${isHost ? ' Tap one to make it tonight’s pick.' : ''}`
          : 'Nobody liked any of these films. Start a new party for a fresh deck.'}
      </Text>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        {ranked.map(({ film, likes }, i) => {
          const fans = votes.filter((v) => v.imdb_id === film.imdb_id && v.liked).map((v) => nameOf(state, v.user_id));
          return (
            <Pressable key={film.imdb_id} disabled={!isHost} onPress={() => pick(film)}
              style={({ pressed }) => [styles.card, styles.rankRow, { marginTop: 0 }, pressed && { opacity: 0.7 }]}
              accessibilityRole={isHost ? 'button' : undefined}>
              <Text style={styles.rank}>{i + 1}</Text>
              <View style={styles.thumb}>
                {film.poster ? <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.memberName} numberOfLines={2}>{film.title}</Text>
                <Text style={styles.memberSub}>{likes} of {members.length} · {fans.join(', ')}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Button title="Done" variant="secondary" style={{ marginTop: space.xl }} onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: space.xl, paddingBottom: 48 },
  muted: { color: colors.textSecondary, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.sm, marginTop: space.md },
  cardText: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3, color: colors.accent },
  code: { fontSize: 52, fontWeight: '900', letterSpacing: 10, color: colors.text, marginVertical: -2 },
  section: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: space.xxl },
  mode: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', borderWidth: 1, borderColor: 'transparent' },
  modeOn: { borderColor: colors.accent },
  modeTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.textTertiary, marginTop: 1, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  member: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  memberBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.accent, fontWeight: '800', fontSize: 16 },
  memberName: { fontSize: 16, fontWeight: '600', color: colors.text },
  memberSub: { fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  danger: { color: '#FF453A', fontSize: 15, fontWeight: '600' },
  bigTitle: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.5, color: colors.text },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, marginBottom: space.md },
  progressText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, flexShrink: 1 },
  winnerTitle: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -0.8, color: colors.text },
  winnerMeta: { fontSize: 14, color: '#D1D1D6' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  rank: { width: 22, fontSize: 18, fontWeight: '800', color: colors.accent, textAlign: 'center' },
  thumb: { width: 44, height: 66, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
});
