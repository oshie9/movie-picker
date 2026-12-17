import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { colors, timing } from '@/design';

const INTS = ['0', '1', '2', '3', '4', '5'];
const HALVES = ['0', '5'];
/** Odometer roll: quick, settles with no wobble, like the iOS timer digits. */
const ROLL = { damping: 26, stiffness: 380, mass: 0.8, overshootClamping: false };

/**
 * A half-step score ("4.5") in SF Pro Rounded whose digits roll to each new value on the UI
 * thread. Dims at 0 (not scored yet).
 */
export function RollingNumber({ value, size = 17, color = colors.text }: { value: SharedValue<number>; size?: number; color?: string }) {
  const line = Math.round(size * 1.2);
  const intStyle = useAnimatedStyle(() => ({ transform: [{ translateY: withSpring(-Math.floor(value.value) * line, ROLL) }] }));
  const halfStyle = useAnimatedStyle(() => ({ transform: [{ translateY: withSpring(-(value.value % 1 ? 1 : 0) * line, ROLL) }] }));
  const wrap = useAnimatedStyle(() => ({ opacity: withTiming(value.value > 0 ? 1 : 0.3, timing.quick) }));
  const digit = { fontSize: size, lineHeight: line, height: line, color };

  const strip = (digits: string[], style: ReturnType<typeof useAnimatedStyle>) => (
    <View style={{ height: line, overflow: 'hidden' }}>
      <Animated.View style={style}>
        {digits.map((d) => <Animated.Text key={d} style={[styles.digit, digit]}>{d}</Animated.Text>)}
      </Animated.View>
    </View>
  );

  return (
    <Animated.View style={[styles.row, wrap]} accessible={false} importantForAccessibility="no-hide-descendants">
      {strip(INTS, intStyle)}
      <Animated.Text style={[styles.digit, digit]}>.</Animated.Text>
      {strip(HALVES, halfStyle)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  digit: { fontFamily: 'ui-rounded', fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'center' },
});
