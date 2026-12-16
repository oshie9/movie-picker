import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import {
  ActionSheetIOS, ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Share, StyleSheet, Text, TextInput,
  useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { Button } from '@/components/button';
import { colors, radius, space } from '@/constants/theme';
import { useAccount } from '@/lib/account';
import { createParty, joinParty } from '@/lib/party';
import { errorText } from '@/lib/supabase';

import { Carousel } from './landing/carousel';

const GOLD = '#E8B96A';
// The tab bar floats over the page, so leave room under the last card.
const TAB_BAR_SPACE = 80;

export function PartyScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { status, error, retry } = useAccount();

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_SPACE }}
        scrollIndicatorInsets={{ bottom: insets.bottom + TAB_BAR_SPACE }}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled">
        <Spotlight width={width} />
        <View style={{ paddingTop: insets.top + 18 }}>
          <Hero />
          <View style={{ marginTop: 26 }}>
            <Carousel width={width} />
          </View>
          <View style={styles.body}>
            <HostJoin />
            <HowItWorks />
            {status === 'ready' ? <Hub /> : null}
            {status === 'error' ? (
              <View style={{ gap: space.md, marginTop: space.xxl, alignItems: 'center' }}>
                <Text style={[styles.text, { textAlign: 'center' }]}>{error ?? 'Couldn’t reach the server.'}</Text>
                <Button title="Try Again" onPress={retry} variant="secondary" />
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Light pouring down from above the screen. It reaches well above the top, so pulling down shows more light, not an edge. */
function Spotlight({ width }: { width: number }) {
  const h = 900;
  return (
    <View pointerEvents="none" style={[styles.spot, { width, height: h, top: -400 }]}>
      <Svg width={width} height={h}>
        <Defs>
          <RadialGradient id="beam" cx="50%" cy="44%" rx="42%" ry="56%">
            <Stop offset="0" stopColor={GOLD} stopOpacity={0.42} />
            <Stop offset="0.35" stopColor={GOLD} stopOpacity={0.14} />
            <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="core" cx="50%" cy="44%" rx="12%" ry="30%">
            <Stop offset="0" stopColor="#FFF4DE" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#FFF4DE" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={width / 2} cy={h * 0.44} rx={width * 0.62} ry={h * 0.56} fill="url(#beam)" />
        <Ellipse cx={width / 2} cy={h * 0.44} rx={width * 0.16} ry={h * 0.3} fill="url(#core)" />
      </Svg>
    </View>
  );
}

function Hero() {
  return (
    <View style={styles.hero}>
      <SymbolView name="person.3" size={40} weight="light" tintColor={GOLD} />
      <Text style={styles.title} accessibilityRole="header">Party</Text>
      <Text style={styles.subtitle}>FIND YOUR NEXT MOVIE TOGETHER.</Text>
    </View>
  );
}

/** Makes sure the online account is ready, asking for a name the first time. Resolves false if it can't be. */
async function ensureOnline(status: string, saveName: (name: string) => Promise<unknown>): Promise<boolean> {
  if (status === 'ready') return true;
  if (status === 'off') {
    Alert.alert('Online Parties Aren’t Set Up Yet', 'Use One iPhone for now: everyone takes turns on this phone.');
    return false;
  }
  if (status === 'needs-name') {
    return new Promise((resolve) => {
      Alert.prompt('What should friends call you?', 'Your name is shown to everyone in the party.', [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        {
          text: 'Continue',
          onPress: (value?: string) => {
            if (!value?.trim()) return resolve(false);
            saveName(value.trim()).then(() => resolve(true), (e) => {
              Alert.alert('Couldn’t Create Your Account', errorText(e));
              resolve(false);
            });
          },
        },
      ], 'plain-text');
    });
  }
  Alert.alert('Still Connecting', 'Try again in a moment.');
  return false;
}

function HostJoin() {
  const { status, saveName } = useAccount();
  const [busy, setBusy] = useState<'host' | 'join' | null>(null);
  const openParty = (id: string) => router.push({ pathname: '/room/[id]', params: { id } });

  const hostOnline = async () => {
    if (!(await ensureOnline(status, saveName))) return;
    setBusy('host');
    try {
      openParty((await createParty()).id);
    } catch (e) {
      Alert.alert('Couldn’t Start a Party', errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const host = () => {
    Haptics.selectionAsync();
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: 'Host a Party',
        message: 'Pass one iPhone around, or everyone swipes on their own phone.',
        options: ['One iPhone', 'Everyone’s Phones', 'Cancel'],
        cancelButtonIndex: 2,
      },
      (i) => {
        if (i === 0) router.push('/pass-the-phone');
        else if (i === 1) hostOnline();
      },
    );
  };

  const join = async () => {
    Haptics.selectionAsync();
    if (!(await ensureOnline(status, saveName))) return;
    Alert.prompt('Join a Party', 'Enter the 4-letter code from the host.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Join',
        onPress: async (value?: string) => {
          const code = (value ?? '').trim().toUpperCase();
          if (code.length < 4) return;
          setBusy('join');
          try {
            openParty((await joinParty(code)).id);
          } catch (e) {
            Alert.alert('Couldn’t Join', errorText(e));
          } finally {
            setBusy(null);
          }
        },
      },
    ], 'plain-text', '', 'default');
  };

  return (
    <View style={styles.actions}>
      <Pressable onPress={host} disabled={!!busy} accessibilityRole="button" accessibilityLabel="Host Party"
        style={({ pressed }) => [styles.action, styles.hostAction, pressed && styles.pressed]}>
        {busy === 'host' ? <ActivityIndicator color="#111" /> : <SymbolView name="person.3" size={26} weight="regular" tintColor="#111" />}
        <Text style={[styles.actionText, { color: '#111' }]}>Host Party</Text>
      </Pressable>
      <Pressable onPress={join} disabled={!!busy} accessibilityRole="button" accessibilityLabel="Join Party"
        style={({ pressed }) => [styles.action, styles.joinAction, pressed && styles.pressed]}>
        <BlurView intensity={30} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
        {busy === 'join' ? <ActivityIndicator color={colors.text} /> : <SymbolView name="rectangle.portrait.and.arrow.right" size={24} weight="regular" tintColor={colors.text} />}
        <Text style={styles.actionText}>Join Party</Text>
      </Pressable>
    </View>
  );
}

function HowItWorks() {
  const explain = () =>
    Alert.alert('How It Works', '1. Host a party on one iPhone, or share a code so everyone joins on their own.\n\n2. Everyone swipes right on films they’d watch tonight.\n\n3. Films everyone likes become matches. Lock in the winner and enjoy the show.');
  const steps: { symbol: SFSymbol; label: string }[] = [
    { symbol: 'person.3', label: 'Pick with\nfriends' },
    { symbol: 'hand.tap', label: 'Swipe &\nvote' },
    { symbol: 'star', label: 'Find\nthe one' },
  ];
  return (
    <View style={{ marginTop: 34 }}>
      <Pressable onPress={explain} style={styles.howHeader} accessibilityRole="button" hitSlop={8}>
        <View style={styles.howLine} />
        <Text style={styles.howTitle}>HOW IT WORKS</Text>
        <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.textSecondary} />
        <View style={styles.howLine} />
      </Pressable>
      <View style={styles.howRow}>
        {steps.map((step, i) => (
          <View key={step.label} style={[styles.howStep, i > 0 && styles.howDivider]}>
            <SymbolView name={step.symbol} size={26} weight="light" tintColor={colors.text} />
            <Text style={styles.howLabel}>{step.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Hub() {
  const { profile, friends, addFriend, saveName } = useAccount();
  const [friendCode, setFriendCode] = useState('');
  const [busy, setBusy] = useState<'friend' | null>(null);

  if (!profile) return null;

  const run = async (kind: 'friend', task: () => Promise<void>, failTitle: string) => {
    setBusy(kind);
    try {
      await task();
    } catch (e) {
      Alert.alert(failTitle, errorText(e));
    } finally {
      setBusy(null);
    }
  };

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
          Signed in as <Text style={{ color: colors.text }}>{profile.name}</Text> · <Text style={{ color: GOLD }}>Change Name</Text>
        </Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#050505' },
  spot: { position: 'absolute', left: 0 },
  hero: { alignItems: 'center', gap: 6 },
  title: { fontSize: 64, lineHeight: 72, fontWeight: '700', letterSpacing: -1.6, color: '#F7F3EC', marginTop: 4 },
  subtitle: { fontSize: 12, fontWeight: '500', letterSpacing: 3.4, color: 'rgba(235,235,245,0.7)' },
  body: { paddingHorizontal: space.xl },
  actions: { flexDirection: 'row', gap: 12, marginTop: 22 },
  action: {
    flex: 1, height: 84, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden',
  },
  hostAction: {
    backgroundColor: '#F1EBE1',
    shadowColor: '#FFC978', shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 0 },
  },
  joinAction: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  actionText: { fontSize: 17, fontWeight: '600', color: colors.text },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
  howHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  howLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)' },
  howTitle: { fontSize: 13, fontWeight: '500', letterSpacing: 3, color: colors.textSecondary },
  howRow: { flexDirection: 'row', marginTop: 22 },
  howStep: { flex: 1, alignItems: 'center', gap: 10 },
  howDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: 'rgba(255,255,255,0.14)' },
  howLabel: { fontSize: 15, lineHeight: 20, color: 'rgba(235,235,245,0.85)', textAlign: 'center' },
  text: { color: colors.textSecondary, fontSize: 16, lineHeight: 23, marginTop: space.md },
  card: { backgroundColor: 'rgba(28,28,31,0.85)', borderRadius: radius.lg, padding: space.lg, gap: space.md, marginTop: space.md },
  cardText: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  input: {
    height: 50, borderRadius: radius.md, backgroundColor: colors.surfaceRaised, paddingHorizontal: 14,
    fontSize: 17, color: colors.text,
  },
  codeInput: { flex: 1, letterSpacing: 3, fontWeight: '700' },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  section: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: colors.text, marginTop: 40 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  bigCode: { fontSize: 28, fontWeight: '800', letterSpacing: 4, color: colors.text, marginTop: 2 },
  friend: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  friendBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: GOLD, fontWeight: '800', fontSize: 16 },
  friendName: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  chevron: { fontSize: 24, color: colors.textTertiary },
  footer: { marginTop: space.xxl, alignItems: 'center' },
  footerText: { fontSize: 13, color: colors.textSecondary },
});
