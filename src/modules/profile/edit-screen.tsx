import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, haptics, imageCache, ListGroup, ListRow, PressableScale, radius, size, space, type } from '@/design';
import { useAccount } from '@/lib/account';

import { Avatar } from './avatar';
import { choosePhoto } from './photo';
import { setProfile, useProfile } from './store';

/** Edit Profile sheet: photo, name, bio, banner and Top 5. */
export function EditProfileScreen() {
  const router = useRouter();
  const profile = useProfile();
  const { profile: account, status, saveName } = useAccount();
  const [name, setName] = useState(account?.name ?? profile.name ?? '');
  const [bio, setBio] = useState(profile.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const done = async () => {
    const clean = name.trim();
    setError(null);
    setProfile({ name: clean || null, bio: bio.trim() || null });
    // Your friends see the account name, so keep it in step when you have an account.
    if (clean && status !== 'off' && clean !== account?.name) {
      setSaving(true);
      try { await saveName(clean); } catch (e) { setSaving(false); setError(e instanceof Error ? e.message : 'Could not save your name.'); haptics.warning(); return; }
      setSaving(false);
    }
    haptics.success();
    router.back();
  };

  const filled = profile.top5.filter(Boolean).length;

  return (
    <>
      <Stack.Screen options={{
        title: 'Edit Profile',
        headerRight: () => (
          <PressableScale onPress={done} disabled={saving} haptic={null} hitSlop={10} accessibilityRole="button" accessibilityLabel="Done">
            <Text style={[type.headline, { color: colors.accent }]}>Done</Text>
          </PressableScale>
        ),
      }} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag">
        <PressableScale style={styles.photo} onPress={() => choosePhoto(profile.photo)} accessibilityRole="button" accessibilityLabel="Change photo">
          <Avatar photo={profile.photo} name={name || 'You'} diameter={112} />
          <Text style={styles.link}>{profile.photo ? 'Change Photo' : 'Add Photo'}</Text>
        </PressableScale>

        <View style={styles.fields}>
          <Field label="Name" value={name} onChangeText={setName} placeholder="Your name" maxLength={40} />
          <View style={styles.separator} />
          <Field label="Bio" value={bio} onChangeText={setBio} placeholder="Films, in a sentence" maxLength={120} multiline />
        </View>
        {error ? <Text style={[type.footnote, { color: colors.danger, marginTop: space.sm }]}>{error}</Text> : null}

        <ListGroup style={{ marginTop: space.xxl }}>
          <ListRow title="Banner" subtitle={profile.banner?.title ?? 'Your highest-rated film'}
            onPress={() => router.push({ pathname: '/profile/pick', params: { mode: 'banner' } })}
            leading={<View style={styles.bannerThumb}>
              {profile.banner ? <Image cachePolicy={imageCache} source={profile.banner.backdrop} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            </View>} />
          <ListRow title="Favorites" subtitle={`${filled} of 5 chosen`} onPress={() => router.push('/profile/favourites')} />
          {profile.banner ? <ListRow title="Use Automatic Banner" haptic="select" onPress={() => setProfile({ banner: null })} /> : null}
        </ListGroup>
      </ScrollView>
    </>
  );
}

function Field({ label, ...input }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput {...input} style={styles.input} placeholderTextColor={colors.textSecondary}
        selectionColor={colors.accent} keyboardAppearance="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: size.gutter, paddingBottom: 48 },
  photo: { alignItems: 'center', gap: space.md, marginVertical: space.lg },
  link: { ...type.subheadline, color: colors.accent },
  fields: { backgroundColor: colors.surface, borderRadius: radius.md, marginTop: space.lg },
  field: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: space.lg, minHeight: size.row, paddingVertical: 14, gap: space.md },
  fieldLabel: { ...type.body, width: 64 },
  input: { ...type.body, flex: 1, padding: 0 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.separator, marginLeft: space.lg },
  bannerThumb: { width: 56, height: 32, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
});
