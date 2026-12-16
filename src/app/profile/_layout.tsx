import { Stack } from 'expo-router';

import { colors } from '@/design';

/** Profile's sheets (Edit Profile, Top 5, banner and film picker) share one modal stack. */
export default function ProfileSheetLayout() {
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: colors.background },
      headerTintColor: colors.text,
      headerShadowVisible: false,
      headerBackButtonDisplayMode: 'minimal',
      contentStyle: { backgroundColor: colors.background },
    }} />
  );
}
