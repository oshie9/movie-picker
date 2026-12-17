import { ScrollView, StyleSheet, Text } from 'react-native';

import { colors, haptics, PressableScale, radius, space, type } from '@/design';

import { MOODS, type Mood } from './moods';

/** One-tap moods under the banner. Tap to filter every row; tap again to clear. */
export function MoodChips({ value, onChange }: { value: Mood | null; onChange: (mood: Mood | null) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {MOODS.map((m) => {
        const on = value?.id === m.id;
        return (
          <PressableScale key={m.id} haptic={null} onPress={() => { haptics.select(); onChange(on ? null : m); }}
            style={[styles.chip, on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text style={[styles.text, on && styles.textOn]}>{m.label}</Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm, paddingHorizontal: space.xl },
  chip: { height: 36, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.primaryFill },
  text: { ...type.subheadline, fontWeight: '600', color: colors.text },
  textOn: { color: colors.onPrimary },
});
