import { ScrollView, StyleSheet, Text } from 'react-native';

import { colors, haptics, PressableScale, radius, size, type } from '@/design';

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
          <PressableScale
            key={f}
            haptic={null}
            onPress={() => {
              if (active) return;
              haptics.select();
              onChange(f);
            }}
            style={[styles.pill, active && styles.pillActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.text, active && styles.textActive]}>{f}</Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 0 },
  row: { gap: 8 },
  pill: {
    height: size.buttonSmall, paddingHorizontal: 18, borderRadius: radius.pill, justifyContent: 'center',
    backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  pillActive: { backgroundColor: colors.primaryFill, borderColor: colors.primaryFill },
  text: { ...type.subheadline, fontWeight: '600', color: colors.metaOnArt },
  textActive: { color: colors.onPrimary },
});
