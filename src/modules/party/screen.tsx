import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, KeyboardAvoidingView, Pressable, Share, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ScreenTitle } from '@/components/screen-title';
import { StretchyHeader, useStretchyScroll } from '@/components/stretchy-header';
import { colors, fonts, radius, space } from '@/constants/theme';
import { useAccount } from '@/lib/account';
import { createParty, joinParty } from '@/lib/party';
import { useLog } from '@/lib/store';
import { errorText } from '@/lib/supabase';

const HEADER_HEIGHT = 250;
// The tab bar floats over the page, so leave room under the last card.
const TAB_BAR_SPACE = 80;

export function PartyScreen() {
  const insets = useSafeAreaInsets();
  const { status, error, retry } = useAccount();
  const { entries } = useLog();
  const { scrollY, scrollProps } = useStretchyScroll();
  // Something you want to watch makes a good party backdrop.
  const art =
    entries.find((e) => e.status === 'watchlist' && e.backdrop)?.backdrop ??
    entries.find((e) => e.backdrop)?.backdrop ??
    null;

  let body;
  if (status === 'off') {
    body = (
      <Text style={styles.text}>
        Playing on separate phones and adding friends need a one-time setup (see “Friends and parties setup” in the
        project’s README). Pass the phone works right now.
      </Text>
    );
  } else if (status === 'loading') {
    body = <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />;
  } else if (status === 'error') {
    body = (
      <View style={{ gap: space.lg }}>
        <Text style={styles.text}>{error ?? 'Could not reach the server.'}</Text>
        <Button title="Try again" onPress={retry} variant="secondary" style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  } else if (status === 'needs-name') {
    body = <NameStep />;
  } else {
    body = <Hub />;
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Animated.ScrollView
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_SPACE }}
        scrollIndicatorInsets={{ bottom: insets.bottom + TAB_BAR_SPACE }}
        keyboardShouldPersistTaps="handled"
        {...scrollProps}>
        <StretchyHeader scrollY={scrollY} height={HEADER_HEIGHT + insets.top} image={art}>
          <View style={styles.headerText}>
            <ScreenTitle>Party</ScreenTitle>
            <Text style={styles.subtitle}>Pick tonight’s film with friends</Text>
          </View>
        </StretchyHeader>
        <View style={styles.body}>
          <LocalPartyCard />
          <Text style={styles.section}>On everyone’s phone</Text>
          {body}
        </View>
      </Animated.ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Pass-the-phone party: works on one phone with no account. */
function LocalPartyCard() {
  return (
    <View style={[styles.card, styles.partyCard]}>
      <Text style={styles.eyebrow}>TONIGHT · ONE PHONE</Text>
      <Text style={styles.partyTitle}>Pass the phone</Text>
      <Text style={styles.cardText}>
        Everyone takes a turn swiping the same films. Right is yes, left is no. Films you all say yes to are your matches.
      </Text>
      <Button title="Start" onPress={() => router.push('/pass-the-phone')} />
    </View>
  );
}

function NameStep() {
  const { saveName } = useAccount();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await saveName(name);
    } catch (e) {
      Alert.alert('Could not create your account', errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { marginTop: space.lg }]}>
      <Text style={styles.cardTitle}>What should friends call you?</Text>
      <Text style={styles.cardText}>
        This creates your account on this phone and shares your films with the friends you add.
      </Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        placeholderTextColor={colors.textTertiary}
        style={styles.input}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="givenName"
        returnKeyType="done"
        onSubmitEditing={submit}
        maxLength={40}
        accessibilityLabel="Your name"
      />
      <Button title="Continue" onPress={submit} busy={busy} disabled={!name.trim()} />
    </View>
  );
}

function Hub() {
  const { profile, friends, addFriend, saveName } = useAccount();
  const [partyCode, setPartyCode] = useState('');
  const [friendCode, setFriendCode] = useState('');
  const [busy, setBusy] = useState<'start' | 'join' | 'friend' | null>(null);

  if (!profile) return null;

  const openParty = (id: string) => router.push({ pathname: '/room/[id]', params: { id } });

  const run = async (kind: 'start' | 'join' | 'friend', task: () => Promise<void>, failTitle: string) => {
    setBusy(kind);
    try {
      await task();
    } catch (e) {
      Alert.alert(failTitle, errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const start = () => run('start', async () => openParty((await createParty()).id), 'Could not start a party');
  const join = () =>
    run('join', async () => {
      const party = await joinParty(partyCode);
      setPartyCode('');
      openParty(party.id);
    }, 'Could not join');
  const add = () =>
    run('friend', async () => {
      const friend = await addFriend(friendCode);
      setFriendCode('');
      Alert.alert('Friend added', `You and ${friend.name} can now see each other’s films.`);
    }, 'Could not add friend');

  const shareCode = () =>
    Share.share({
      message: `Add me on Movie Picker! Open the Party tab and enter my friend code: ${profile.friend_code}`,
    });

  const rename = () =>
    Alert.prompt('Your name', 'This is what friends see.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save', onPress: (value?: string) => value && saveName(value).catch((e) => Alert.alert('Could not save', errorText(e))) },
    ], 'plain-text', profile.name);

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>SEPARATE PHONES</Text>
        <Text style={styles.partyTitle}>Party with a code</Text>
        <Text style={styles.cardText}>
          Start a party, share the code, and everyone swipes the same films at once. The first film you all like wins.
        </Text>
        <Button title="Start a party" onPress={start} busy={busy === 'start'} />
        <View style={styles.row}>
          <TextInput
            value={partyCode}
            onChangeText={(t) => setPartyCode(t.toUpperCase())}
            placeholder="Party code"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, styles.codeInput]}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={4}
            returnKeyType="go"
            onSubmitEditing={join}
            accessibilityLabel="Party code"
          />
          <Button title="Join" onPress={join} variant="secondary" busy={busy === 'join'} disabled={partyCode.trim().length < 4} />
        </View>
      </View>

      <Text style={styles.section}>Friends</Text>
      <View style={styles.card}>
        <View style={styles.codeRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardText}>Your friend code</Text>
            <Text style={styles.bigCode} selectable>{profile.friend_code}</Text>
          </View>
          <Button title="Share" onPress={shareCode} variant="secondary" />
        </View>
        <View style={styles.row}>
          <TextInput
            value={friendCode}
            onChangeText={(t) => setFriendCode(t.toUpperCase())}
            placeholder="Friend’s code"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, styles.codeInput]}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={add}
            accessibilityLabel="Friend’s code"
          />
          <Button title="Add" onPress={add} variant="secondary" busy={busy === 'friend'} disabled={friendCode.trim().length < 6} />
        </View>
      </View>

      {friends.length ? (
        <View style={[styles.card, { paddingVertical: space.xs, gap: 0 }]}>
          {friends.map((f, i) => (
            <Pressable
              key={f.id}
              onPress={() => router.push({ pathname: '/friend/[id]', params: { id: f.id, name: f.name } })}
              style={({ pressed }) => [styles.friend, i > 0 && styles.friendBorder, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={`${f.name}’s films`}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{f.name.slice(0, 1).toUpperCase()}</Text></View>
              <Text style={styles.friendName}>{f.name}</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={[styles.text, { fontSize: 14 }]}>No friends yet. Share your code, or add theirs.</Text>
      )}

      <Pressable onPress={rename} style={styles.footer} accessibilityRole="button">
        <Text style={styles.footerText}>
          Signed in as <Text style={{ color: colors.text }}>{profile.name}</Text> · <Text style={{ color: colors.accent }}>Change name</Text>
        </Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  headerText: { paddingHorizontal: space.xl, paddingBottom: space.xs },
  subtitle: { fontSize: 15, color: '#D1D1D6', marginTop: 2 },
  body: { paddingHorizontal: space.xl },
  text: { color: colors.textSecondary, fontSize: 16, lineHeight: 23, marginTop: space.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md, marginTop: space.md },
  partyCard: { marginTop: space.lg, borderWidth: 1, borderColor: 'rgba(245,184,61,0.25)' },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.3, color: colors.accent },
  partyTitle: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 34, color: colors.text, marginTop: -4 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  cardText: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  input: {
    height: 50, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, paddingHorizontal: 14,
    fontSize: 17, color: colors.text,
  },
  codeInput: { flex: 1, letterSpacing: 3, fontWeight: '700' },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  section: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: space.xxl },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  bigCode: { fontSize: 28, fontWeight: '800', letterSpacing: 4, color: colors.text, marginTop: 2 },
  friend: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  friendBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.accent, fontWeight: '800', fontSize: 16 },
  friendName: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  chevron: { fontSize: 24, color: colors.textTertiary },
  footer: { marginTop: space.xxl, alignItems: 'center' },
  footerText: { fontSize: 13, color: colors.textSecondary },
});
