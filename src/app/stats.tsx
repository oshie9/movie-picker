// The Stats page lives in its own module (src/modules/stats). It now opens from Profile.
import { Stack } from 'expo-router';

import { StatsScreen } from '@/modules/stats';

export default function StatsPage() {
  return (
    <>
      <Stack.Screen options={{ headerTransparent: true, headerTitle: '', headerBackButtonDisplayMode: 'minimal', scrollEdgeEffects: { top: 'hidden' } }} />
      <StatsScreen />
    </>
  );
}
