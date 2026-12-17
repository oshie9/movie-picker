import { StyleSheet, Text, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { colors, timing } from '@/design';

const SIZE = 60;
const LINE = 68;
const INTS = ['0', '1', '2', '3', '4', '5'];
const HALVES = ['0', '5'];
/** Odometer roll: quick, settles with no wobble, like the iOS timer digits. */
const ROLL = { damping: 26, stiffness: 380, mass: 0.8, overshootClamping: false };

/**
 * The big live rating ("4.5") above the stars, in SF Pro Rounded. Each digit is a strip that rolls
 * to the new value on the UI thread while you slide. Goes gold at 5.
 */
export function RollingNumber({ value, active, five }: { value: SharedValue<number>; active: SharedValue<number>; five: SharedValue<number> }) {
  const intStyle = useAnimatedStyle(() => ({ transform: [{ translateY: withSpring(-Math.floor(value.value) * LINE, ROLL) }] }));
  const halfStyle = useAnimatedStyle(() => ({ transform: [{ translateY: withSpring(-(value.value % 1 ? 1 : 0) * LINE, ROLL) }] }));
  const wrap = useAnimatedStyle(() => ({
    opacity: withTiming(value.value > 0 ? 1 : 0.28, timing.quick),
    transform: [{ scale: withSpring(1 + active.value * 0.08 + five.value * 0.06, ROLL) }],
  }));
  const tint = useAnimatedStyle(() => ({ color: interpolateColor(five.value, [0, 1], [colors.text, colors.gold]) }));

  const strip = (digits: string[], style: ReturnType<typeof useAnimatedStyle>) => (
    <View style={styles.window}>
      <Animated.View style={style}>
        {digits.map((d) => <Animated.Text key={d} style={[styles.digit, tint]}>{d}</Animated.Text>)}
      </Animated.View>
    </View>
  );

  return (
    <Animated.View style={[styles.row, wrap]} accessible={false} importantForAccessibility="no-hide-descendants">
      {strip(INTS, intStyle)}
      <Animated.Text style={[styles.digit, styles.dot, tint]}>.</Animated.Text>
      {strip(HALVES, halfStyle)}
      <Text style={styles.outOf}>/5</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'center' },
  window: { height: LINE, overflow: 'hidden' },
  digit: {
    fontFamily: 'ui-rounded', fontSize: SIZE, lineHeight: LINE, height: LINE, fontWeight: '700',
    fontVariant: ['tabular-nums'], letterSpacing: -1, color: colors.text, textAlign: 'center',
  },
  dot: { marginHorizontal: -1 },
  outOf: { fontFamily: 'ui-rounded', fontSize: 20, lineHeight: 26, fontWeight: '600', color: colors.textSecondary, marginLeft: 4, marginBottom: 10 },
});
