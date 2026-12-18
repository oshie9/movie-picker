import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, size } from '@/design';

import { useFindTonightSettings } from './settings';

/**
 * Movies > Watchlist: "Watchlist Roulette". Opens the Discovery Queue straight onto My Watchlist,
 * in weighted-random order.
 */
export function WatchlistRouletteButton({ count }: { count: number }) {
  const router = useRouter();
  const s = useFindTonightSettings();
  if (!s.enabled || !s.rouletteButton || count < 2) return null;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.wrap}>
      <Button title="Watchlist Roulette" icon="dice.fill" variant="glass" haptic="press"
        onPress={() => router.push({ pathname: '/find', params: { source: 'watchlist' } })}
        accessibilityLabel="Watchlist Roulette: swipe through your watchlist" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: size.gutter, marginTop: 12 },
});
