import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, size } from '@/design';

import { useFindTonightSettings } from './settings';

/**
 * Movies > Watchlist: "Watchlist Roulette". Opens Find Tonight with My Watchlist as the source:
 * pick a mood and time, and it draws from your watchlist, weighted by how well each film fits.
 */
export function WatchlistRouletteButton({ count }: { count: number }) {
  const router = useRouter();
  const s = useFindTonightSettings();
  if (!s.enabled || !s.rouletteButton || count < 2) return null;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.wrap}>
      <Button title="Watchlist Roulette" icon="dice.fill" variant="glass" haptic="press"
        onPress={() => router.push({ pathname: '/find', params: { source: 'watchlist' } })}
        accessibilityLabel="Watchlist Roulette: let Find Tonight pick from your watchlist" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: size.gutter, marginTop: 12 },
});
