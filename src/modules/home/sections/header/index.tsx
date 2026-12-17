import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppWordmark, colors, IconButton, size, space, type } from '@/design';

/**
 * Discover's top: the SeenIt wordmark in the same spot and size as the Movies and Party titles,
 * "Find your next movie" under it, and a glass search button on the right that opens Search.
 */
export function DiscoverHeader() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 12 }]}>
      <View style={styles.words}>
        <AppWordmark />
        <Text style={styles.subtitle} numberOfLines={1}>Find your next movie</Text>
      </View>
      <IconButton icon="magnifyingglass" size={42} haptic="tap" accessibilityLabel="Search"
        onPress={() => router.navigate('/search')} style={styles.search} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: size.gutter, gap: space.md },
  words: { flex: 1 },
  subtitle: { ...type.callout, color: colors.textSecondary, marginTop: 2 },
  search: { marginTop: 2 },
});
