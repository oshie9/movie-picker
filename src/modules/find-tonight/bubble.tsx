import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { colors, GlassSurface, PressableScale, shadow, space, type } from '@/design';

import { MOODS } from './moods';
import { useFindTonightEnabled } from './settings';

const HEIGHT = 84;
const RADIUS = HEIGHT / 2;
const PREVIEW = MOODS.filter((m) => ['cozy', 'funny', 'romantic', 'mind', 'scary', 'epic'].includes(m.id));

/**
 * The large glass Discovery Queue bubble that sits inside Pick of the Day, under the film's buttons.
 * A capsule of frosted glass with the mood colours drifting slowly through it, a warm-white stack
 * button glowing on the left, the name and "Pick a mood and swipe away", and a chevron. Opens /find.
 * Hidden when Settings > Discovery Queue switches the whole feature off.
 */
export function DiscoveryQueueBubble() {
  const router = useRouter();
  const on = useFindTonightEnabled();
  // One slow breath (about 7 s a cycle) moves the mood light across the glass, on the UI thread.
  const drift = useSharedValue(0);
  useEffect(() => {
    drift.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [drift]);
  const lightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(drift.value, [0, 1], [-40, 40]) }],
    opacity: interpolate(drift.value, [0, 0.5, 1], [0.85, 1, 0.85]),
  }));
  const glowStyle = useAnimatedStyle(() => ({ shadowOpacity: interpolate(drift.value, [0, 1], [0.35, 0.6]) }));

  if (!on) return null;
  return (
    <View style={[styles.wrap, shadow.card]}>
      <PressableScale onPress={() => router.push('/find')} haptic="press" style={styles.bubble}
        accessibilityRole="button" accessibilityLabel="Discovery Queue. Pick a mood and swipe away.">
        <Animated.View style={[styles.light, lightStyle]} pointerEvents="none">
          <LinearGradient colors={['rgba(191,90,242,0.34)', 'rgba(255,107,90,0.22)', 'rgba(245,184,61,0.30)', 'rgba(100,210,255,0.22)']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <GlassSurface intensity={30} edge={false} style={[StyleSheet.absoluteFill, styles.round]} />
        {/* Light from above on the glass, like Apple's capsules. */}
        <LinearGradient colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']} locations={[0, 0.55]}
          style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={styles.body} pointerEvents="none">
          <Animated.View style={[styles.go, shadow.glow(colors.warmLight, 0.45), glowStyle]}>
            <SymbolView name="rectangle.stack.fill" size={22} weight="semibold" tintColor={colors.onPrimary} />
          </Animated.View>
          <View style={styles.words}>
            <Text style={styles.title} numberOfLines={1}>Discovery Queue</Text>
            <View style={styles.subRow}>
              <Text style={styles.sub} numberOfLines={1}>Pick a mood and swipe away</Text>
            </View>
            <View style={styles.moods}>
              {PREVIEW.map((m) => <SymbolView key={m.id} name={m.icon} size={12} weight="semibold" tintColor={m.tint} />)}
            </View>
          </View>
          <SymbolView name="chevron.right" size={15} weight="bold" tintColor={colors.textOnArt} style={styles.chevron} />
        </View>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: RADIUS, alignSelf: 'stretch' },
  bubble: {
    height: HEIGHT, borderRadius: RADIUS, overflow: 'hidden', backgroundColor: 'rgba(28,28,31,0.6)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  round: { borderRadius: RADIUS },
  light: { position: 'absolute', top: 0, bottom: 0, left: -40, right: -40 },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: space.lg, gap: space.md },
  go: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primaryFill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  title: { ...type.title3, fontWeight: '800', color: colors.text },
  subRow: { marginTop: 1 },
  sub: { ...type.footnote, color: colors.textOnArt },
  moods: { flexDirection: 'row', gap: 10, marginTop: 5, opacity: 0.9 },
  chevron: { width: 15, height: 15 },
});
