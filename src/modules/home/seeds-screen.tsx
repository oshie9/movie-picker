import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { colors, space, type } from '@/design';

/** Placeholder for the Taste Seeds picker (built next). */
export function SeedsScreen() {
  return (
    <View style={styles.screen}>
      <Animated.View entering={FadeInDown.springify().damping(20)} style={styles.body}>
        <SymbolView name="sparkles" size={44} weight="semibold" tintColor={colors.accent} />
        <Text style={styles.title}>Taste Seeds</Text>
        <Text style={styles.text}>Coming next: pick a few films you love and Discover will find more like them.</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  body: { alignItems: 'center', paddingHorizontal: space.xxl, gap: space.md },
  title: { ...type.largeTitle, textAlign: 'center' },
  text: { ...type.callout, color: colors.textSecondary, textAlign: 'center', lineHeight: 22 },
});
