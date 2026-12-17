import { Stack } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { colors } from '@/constants/theme';
import { AchievementsSettingsSection } from '@/modules/achievements';
import { FilmPageSettingsSection } from '@/modules/film-core';
import { ListsSettingsSection } from '@/modules/lists';
import { MyMoviesSettingsSection } from '@/modules/my-movies';
import { SyncSettingsSection } from '@/modules/sync';

/**
 * App settings. Each module adds its own section here; keep this file to a list of sections.
 */
export default function Settings() {
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Settings',
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
        }}
      />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <MyMoviesSettingsSection />
        <ListsSettingsSection />
        <FilmPageSettingsSection />
        <AchievementsSettingsSection />
        <SyncSettingsSection />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingTop: 20, gap: 28 },
});
