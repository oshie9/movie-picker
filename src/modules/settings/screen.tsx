import Constants from 'expo-constants';
import { SymbolView } from 'expo-symbols';
import { Stack, useRouter } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { colors, haptics, ListGroup, ListRow, PressableScale, size, space, type } from '@/design';
import { useAccount } from '@/lib/account';
import { AchievementsSettingsSection } from '@/modules/achievements';
import { FilmPageSettingsSection } from '@/modules/film-core';
import { FindTonightSettingsSection } from '@/modules/find-tonight';
import { DiscoverSettingsSection } from '@/modules/home';
import { ListsSettingsSection } from '@/modules/lists';
import { MyMoviesSettingsSection } from '@/modules/my-movies';
import { PartySettingsSection } from '@/modules/party';
import { RecsSettingsSection } from '@/modules/recs';
import { useProfile } from '@/modules/profile';
import { SyncSettingsSection } from '@/modules/sync';

/**
 * App settings, opened from the gear on Profile. A sheet in Profile's modal stack, laid out like iOS Settings.
 * Each module owns its own section; keep this file to the list of sections.
 */
export function SettingsScreen() {
  const router = useRouter();
  const { profile: account } = useAccount();
  const profile = useProfile();
  const name = account?.name ?? profile.name;
  const code = account?.friend_code;
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Settings',
          headerLargeTitle: true,
          headerLargeTitleShadowVisible: false,
          headerLargeStyle: { backgroundColor: colors.background },
          headerRight: () => (
            <PressableScale onPress={() => router.back()} haptic="tap" hitSlop={12} accessibilityRole="button" accessibilityLabel="Done">
              <Text style={styles.done}>Done</Text>
            </PressableScale>
          ),
        }}
      />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <ListGroup header="Account" footer={code ? 'Friends add you with your friend code.' : undefined}>
          <ListRow
            title="Name"
            onPress={() => router.push('/profile/edit')}
            trailing={<Value text={name || 'Add Name'} chevron />}
            accessibilityLabel={`Name, ${name || 'not set'}. Edit profile`}
          />
          {code ? (
            <ListRow
              title="Friend Code"
              onPress={() => { haptics.tap(); Share.share({ message: `Add me on Movie Picker: ${code}` }).catch(() => {}); }}
              haptic={null}
              trailing={<Value text={code} />}
              accessibilityLabel={`Friend code ${code}. Share`}
            />
          ) : null}
        </ListGroup>
        <SyncSettingsSection />
        <DiscoverSettingsSection />
        <FindTonightSettingsSection />
        <RecsSettingsSection />
        <MyMoviesSettingsSection />
        <ListsSettingsSection />
        <PartySettingsSection />
        <FilmPageSettingsSection />
        <AchievementsSettingsSection />
        <ListGroup header="About" footer="Film data and images from TMDB and OMDb. This product uses the TMDB API but is not endorsed or certified by TMDB.">
          <ListRow title="Version" trailing={<Value text={version} />} />
        </ListGroup>
      </ScrollView>
    </>
  );
}

function Value({ text, chevron }: { text: string; chevron?: boolean }) {
  return (
    <View style={styles.valueRow}>
      <Text style={styles.value} numberOfLines={1}>{text}</Text>
      {chevron ? <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textTertiary} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: size.gutter, paddingTop: space.md, paddingBottom: space.xxl * 2, gap: space.xxl },
  done: { ...type.headline, color: colors.accent },
  value: { ...type.body, color: colors.textSecondary, maxWidth: 180 },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
