import { Stack } from 'expo-router';

import { colors } from '@/constants/theme';

// The Search tab's own stack, so iOS can show its native search field. Screen lives in src/modules/my-movies.
export default function SearchLayout() {
  return (
    <Stack
      screenOptions={{
        title: 'Search',
        headerLargeTitle: true,
        headerTransparent: true,
        headerTintColor: colors.text,
        headerLargeTitleStyle: { color: colors.text },
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
