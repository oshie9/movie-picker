import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { colors, GlassSurface, PressableScale, size, spring, type } from '@/design';

import { SOURCES, TIMES, type SourceId, type TimeId } from './moods';

const H = 32;

/**
 * The queue's small filters: length (Any length / Under 90 / ~2 hrs) and source (Anything / My
 * Watchlist / Rewatch), as one row of glass capsules. The chosen one fills warm white, on a spring.
 */
export function QueueFilters({ time, source, onTime, onSource }: {
  time: TimeId; source: SourceId; onTime: (t: TimeId) => void; onSource: (s: SourceId) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.scroll}>
      {TIMES.map((t) => (
        <SmallPill key={t.id} label={t.label} icon={t.icon} selected={time === t.id} onPress={() => { if (time !== t.id) onTime(t.id); }} />
      ))}
      <View style={styles.divider} />
      {SOURCES.map((s) => (
        <SmallPill key={s.id} label={s.label} icon={s.icon} selected={source === s.id} onPress={() => { if (source !== s.id) onSource(s.id); }} />
      ))}
    </ScrollView>
  );
}

function SmallPill({ label, icon, selected, onPress }: { label: string; icon: SFSymbol; selected: boolean; onPress: () => void }) {
  const lit = useSharedValue(selected ? 1 : 0);
  useEffect(() => { lit.set(withSpring(selected ? 1 : 0, spring.snappy)); }, [selected, lit]);
  const fill = useAnimatedStyle(() => ({ opacity: lit.get() }));
  const text = useAnimatedStyle(() => ({ color: interpolateColor(lit.get(), [0, 1], [colors.text, colors.onPrimary]) }));
  return (
    <PressableScale onPress={onPress} haptic="select" accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ selected }} style={styles.pill}>
      <GlassSurface intensity={30} style={[StyleSheet.absoluteFill, styles.round]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.round, styles.fill, fill]} />
      <SymbolView name={icon} size={12} weight="semibold" tintColor={selected ? colors.onPrimary : colors.textSecondary} />
      <Animated.Text style={[styles.label, text]} numberOfLines={1}>{label}</Animated.Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, marginHorizontal: -size.gutter },
  row: { paddingHorizontal: size.gutter, gap: 8, alignItems: 'center' },
  pill: { height: H, borderRadius: H / 2, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  round: { borderRadius: H / 2 },
  fill: { backgroundColor: colors.primaryFill },
  label: { ...type.footnote, fontWeight: '600' } as const,
  divider: { width: StyleSheet.hairlineWidth, height: 18, backgroundColor: colors.glassEdge, marginHorizontal: 2 },
});
