import { SymbolView } from 'expo-symbols';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { colors, haptics, PressableScale, radius, size, type } from '@/design';

/** Off for now (Mathieu, 2026-12-17). Turn on to bring the All tab back. */
const SHOW_ALL = false;

/** Lists comes from the Lists module and sits before Watchlist, which stays far right. */
const ALL_FILTERS = ['All', 'Watched', 'Favourites', 'Lists', 'Watchlist'] as const;
export type Filter = (typeof ALL_FILTERS)[number];
export const FILTERS: readonly Filter[] = SHOW_ALL ? ALL_FILTERS : ALL_FILTERS.filter((f) => f !== 'All');
export const DEFAULT_FILTER: Filter = SHOW_ALL ? 'All' : 'Watched';

type Props = {
  value: Filter;
  onChange: (f: Filter) => void;
  inset: number;
  /** Text of the active genre/decade refinement, shown as a removable pill. */
  refinement?: string | null;
  onClearRefinement?: () => void;
  /** Shows the Lists tab (Lists module switch in Settings). */
  showLists?: boolean;
};

export function FilterPills({ value, onChange, inset, refinement, onClearRefinement, showLists }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.row, { paddingHorizontal: inset }]}
      style={styles.scroller}
    >
      {FILTERS.filter((f) => showLists || f !== 'Lists').map((f) => {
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
      {refinement ? (
        <PressableScale
          haptic="select"
          onPress={onClearRefinement}
          style={[styles.pill, styles.refine]}
          accessibilityRole="button"
          accessibilityLabel={`Clear filter: ${refinement}`}
        >
          <Text style={[styles.text, styles.refineText]}>{refinement}</Text>
          <SymbolView name="xmark" size={11} weight="bold" tintColor={colors.accent} />
        </PressableScale>
      ) : null}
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
  refine: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderColor: colors.accent, backgroundColor: 'transparent' },
  refineText: { color: colors.accent },
});
