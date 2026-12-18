import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { colors, GlassSurface, PressableScale, space, type } from '@/design';

import { useFindTonightEnabled } from './settings';

const HEIGHT = 68;
const RADIUS = 22;

/**
 * The Discovery Queue platter under Pick of the Day's buttons (refined 2026-12-18, Mathieu: "Apple-like,
 * calm"). One still piece of frosted glass with continuous corners and a soft light from above: a quiet
 * round icon well, "Discovery Queue" with one line under it, and a chevron. No colour drift, no mood
 * icons, no glow, so it sits under the hero like an Apple list platter instead of competing with it.
 * Opens /find. Hidden when Settings > Discovery Queue switches the whole feature off.
 */
export function DiscoveryQueueBubble() {
  const router = useRouter();
  const on = useFindTonightEnabled();
  if (!on) return null;
  return (
    <PressableScale onPress={() => router.push('/find')} haptic="press" style={styles.bubble}
      accessibilityRole="button" accessibilityLabel="Discovery Queue. Pick a mood and swipe.">
      <GlassSurface intensity={40} edge={false} style={[StyleSheet.absoluteFill, styles.round]} />
      {/* A faint light from above on the glass, like Apple's platters. */}
      <LinearGradient colors={['rgba(255,255,255,0.07)', 'rgba(255,255,255,0)']} locations={[0, 0.6]}
        style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={styles.body} pointerEvents="none">
        <View style={styles.well}>
          <SymbolView name="rectangle.stack.fill" size={18} weight="medium" tintColor={colors.text} />
        </View>
        <View style={styles.words}>
          <Text style={styles.title} numberOfLines={1}>Discovery Queue</Text>
          <Text style={styles.sub} numberOfLines={1}>Pick a mood and swipe</Text>
        </View>
        <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textSecondary} style={styles.chevron} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  bubble: {
    alignSelf: 'stretch', height: HEIGHT, borderRadius: RADIUS, borderCurve: 'continuous', overflow: 'hidden',
    backgroundColor: 'rgba(28,28,31,0.5)', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  round: { borderRadius: RADIUS, borderCurve: 'continuous' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: space.md, paddingRight: space.lg, gap: space.md },
  well: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  title: { ...type.headline, color: colors.text },
  sub: { ...type.footnote, marginTop: 1 },
  chevron: { width: 13, height: 13 },
});
