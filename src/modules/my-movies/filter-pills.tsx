import * as Haptics from 'expo-haptics';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { colors, radius } from '@/constants/theme';

export const FILTERS = ['All', 'Watched', 'Watchlist', 'Favorites'] as const;
export type Filter = (typeof FILTERS)[number];

type Props = { value: Filter; onChange: (f: Filter) => void; inset: number };

export function FilterPills({ value, onChange, inset }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.row, { paddingHorizontal: inset }]}
      style={styles.scroller}
    >
      {FILTERS.map((f) => {
        const active = f === value;
        return (
          <Pressable
            key={f}
            onPress={() => {
              if (!active) Haptics.selectionAsync();
              onChange(f);
            }}
            style={[styles.pill, active && styles.pillActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.text, active && styles.textActive]}>{f}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 0 },
  row: { gap: 8 },
  pill: {
    height: 36, paddingHorizontal: 18, borderRadius: radius.pill, justifyContent: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  pillActive: { backgroundColor: colors.text, borderColor: colors.text },
  text: { fontSize: 14, fontWeight: '600', color: '#D1D1D6' },
  textActive: { color: colors.onAccent },
});
