import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { colors, GlassSurface, PressableScale, shadow, size, space, TILE_PRESS_SCALE, type } from '@/design';

import { MOODS } from './moods';
import { useFindTonightEnabled } from './settings';

const RADIUS = 24;
const PREVIEW = MOODS.filter((m) => ['cozy', 'funny', 'romantic', 'mind', 'scary', 'epic'].includes(m.id));

/**
 * The Discover entry: a glass card under Pick of the Day. Mood colours glow softly through the glass;
 * a row of lit mood icons hints at what's inside. Tap to open the Discovery Queue.
 */
export function FindTonightCard() {
  const router = useRouter();
  const on = useFindTonightEnabled();
  if (!on) return null;
  return (
    <View style={[styles.wrap, shadow.card]}>
      <PressableScale onPress={() => router.push('/find')} haptic="tap" scale={TILE_PRESS_SCALE} style={styles.card}
        accessibilityRole="button" accessibilityLabel="Discovery Queue. Pick a mood and swipe away.">
        <LinearGradient colors={['rgba(191,90,242,0.22)', 'rgba(255,107,90,0.14)', 'rgba(245,184,61,0.20)']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <GlassSurface intensity={28} edge={false} style={[StyleSheet.absoluteFill, styles.round]} />
        <LinearGradient colors={['rgba(255,255,255,0.10)', 'rgba(255,255,255,0)']} locations={[0, 0.45]} style={StyleSheet.absoluteFill} />
        <View style={styles.body}>
          <View style={styles.words}>
            <Text style={[type.eyebrow, styles.eyebrow]}>CAN’T DECIDE?</Text>
            <Text style={styles.title}>Discovery Queue</Text>
            <Text style={styles.sub} numberOfLines={2}>Pick a mood and swipe away</Text>
            <View style={styles.moods}>
              {PREVIEW.map((m) => (
                <SymbolView key={m.id} name={m.icon} size={14} weight="semibold" tintColor={m.tint} />
              ))}
            </View>
          </View>
          <View style={styles.go}>
            <SymbolView name="rectangle.stack.fill" size={20} weight="semibold" tintColor={colors.onPrimary} />
          </View>
        </View>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.lg, marginHorizontal: size.gutter, borderRadius: RADIUS },
  card: { borderRadius: RADIUS, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  round: { borderRadius: RADIUS },
  body: { flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: space.md },
  words: { flex: 1, gap: 4 },
  eyebrow: { color: colors.warmLight },
  title: { ...type.title2, fontWeight: '800' },
  sub: { ...type.footnote, color: colors.textOnArt },
  moods: { flexDirection: 'row', gap: 12, marginTop: space.sm, opacity: 0.9 },
  go: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primaryFill, alignItems: 'center', justifyContent: 'center',
    ...shadow.glow(colors.warmLight, 0.45),
  },
});
