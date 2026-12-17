import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { colors, GlassSurface, PressableScale, radius, space, TILE_PRESS_SCALE, type } from '@/design';

/** Taste Seeds entry under the hero: opens the seed picker. */
export function SeedsCard() {
  const router = useRouter();
  return (
    <PressableScale onPress={() => router.push('/discover/seeds')} haptic="tap" scale={TILE_PRESS_SCALE} style={styles.card}
      accessibilityRole="button" accessibilityLabel="Taste Seeds. Pick a few films you love. We'll find more.">
      <GlassSurface style={[StyleSheet.absoluteFill, styles.round]} intensity={28} />
      <View style={styles.icon}>
        <SymbolView name="sparkles" size={18} weight="semibold" tintColor={colors.accent} />
      </View>
      <View style={styles.words}>
        <Text style={styles.eyebrow}>TASTE SEEDS</Text>
        <Text style={styles.text}>Pick a few films you love. We’ll find more.</Text>
      </View>
      <SymbolView name="chevron.right" size={14} weight="semibold" tintColor={colors.textTertiary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg,
    borderRadius: radius.lg, overflow: 'hidden',
  },
  round: { borderRadius: radius.lg },
  icon: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(245,184,61,0.14)',
  },
  words: { flex: 1, gap: 3 },
  eyebrow: { ...type.eyebrow, color: colors.accent },
  text: { ...type.subheadline, fontWeight: '600', color: colors.text },
});
