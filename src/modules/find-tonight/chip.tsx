import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { colors, GlassSurface, PressableScale, radius, spring, type } from '@/design';

/**
 * A big glass choice: frosted, with the choice's own light blooming behind it when picked
 * (warm rim, tinted glow, icon lit). The light comes and goes on a spring.
 */
export function GlassChip({ label, icon, tint = colors.warmLight, selected, onPress, height = 64, style, detail, pill }: {
  label: string;
  icon: SFSymbol;
  tint?: string;
  selected: boolean;
  onPress: () => void;
  height?: number;
  style?: StyleProp<ViewStyle>;
  /** A quiet second line, right-aligned. */
  detail?: string;
  /** Fully rounded capsule (the mood pills), content centred. */
  pill?: boolean;
}) {
  const R = pill ? height / 2 : CHIP_R;
  const round = { borderRadius: R, overflow: 'hidden' as const };
  const lit = useSharedValue(selected ? 1 : 0);
  useEffect(() => { lit.set(withSpring(selected ? 1 : 0, spring.snappy)); }, [selected, lit]);

  const glow = useAnimatedStyle(() => ({ opacity: lit.get(), transform: [{ scale: 0.9 + 0.1 * lit.get() }] }));
  const rim = useAnimatedStyle(() => ({
    borderColor: interpolateColor(lit.get(), [0, 1], [colors.glassEdge, tint]),
    borderWidth: interpolate(lit.get(), [0, 1], [StyleSheet.hairlineWidth, 1.3]),
  }));
  const iconPop = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.12 * lit.get() }] }));

  return (
    <PressableScale onPress={onPress} haptic="select" accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ selected }} style={[styles.wrap, { height, borderRadius: R }, style]}>
      <Animated.View pointerEvents="none" style={[styles.glow, { shadowColor: tint, borderRadius: R }, glow]} />
      <GlassSurface intensity={34} edge={false} style={[StyleSheet.absoluteFill, round]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, round, { backgroundColor: `${tint}22` }, glow]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, round, rim]} />
      <View style={[styles.row, pill && styles.centred]}>
        <Animated.View style={iconPop}>
          <SymbolView name={icon} size={20} weight="semibold" tintColor={selected ? tint : colors.text} />
        </Animated.View>
        <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
        {detail ? <Text style={styles.detail} numberOfLines={1}>{detail}</Text> : null}
      </View>
    </PressableScale>
  );
}

const CHIP_R = radius.lg + 4;

const styles = StyleSheet.create({
  wrap: { justifyContent: 'center' },
  glow: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.backgroundDeep,
    shadowOpacity: 0.7, shadowRadius: 20, shadowOffset: { width: 0, height: 0 },
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18 },
  centred: { justifyContent: 'center', gap: 9 },
  label: { ...type.headline, flexShrink: 1 },
  detail: { ...type.footnote, marginLeft: 'auto' },
});
