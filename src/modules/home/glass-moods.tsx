import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { colors, GlassSurface, haptics, PressableScale, radius, space, spring, type } from '@/design';

import { MOODS, type Mood } from './moods';

/**
 * A slim row of frosted mood chips under the Tonight hero. Tap to filter every row; tap again to
 * clear. The chosen chip fills with warm white on a spring.
 */
export function GlassMoods({ value, onChange }: { value: Mood | null; onChange: (mood: Mood | null) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {MOODS.map((m) => {
        const on = value?.id === m.id;
        return <Chip key={m.id} label={m.label} on={on} onPress={() => { haptics.select(); onChange(on ? null : m); }} />;
      })}
    </ScrollView>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const lit = useSharedValue(on ? 1 : 0);
  useEffect(() => { lit.set(withSpring(on ? 1 : 0, spring.snappy)); }, [on, lit]);
  const fill = useAnimatedStyle(() => ({ opacity: lit.get() }));
  return (
    <PressableScale haptic={null} onPress={onPress} style={styles.chip} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <GlassSurface style={[StyleSheet.absoluteFill, styles.pill]} intensity={30} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.pill, styles.fill, fill]} />
      <Text style={[styles.text, on && styles.textOn]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm, paddingHorizontal: space.xl },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', overflow: 'hidden' },
  pill: { borderRadius: radius.pill },
  fill: { backgroundColor: colors.primaryFill },
  text: { ...type.footnote, fontWeight: '600', color: colors.text },
  textOn: { color: colors.onPrimary },
});
