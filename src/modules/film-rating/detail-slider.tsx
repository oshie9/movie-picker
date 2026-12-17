import { SymbolView, type SFSymbol } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, easeOut, type } from '@/design';

import { RollingNumber } from './rolling-number';

const ROW = 44;
const THUMB = 24;
const MOVE = { duration: 80, easing: easeOut };

/** Track x to a half step, 0.5 to 5. */
function stepAt(x: number, width: number) {
  'worklet';
  const t = Math.min(1, Math.max(0, (x - THUMB / 2) / Math.max(1, width - THUMB)));
  return 0.5 + Math.round(t * 9) * 0.5;
}

type Props = {
  icon: SFSymbol;
  label: string;
  /** 0 = untouched, else 0.5 to 5. */
  value: SharedValue<number>;
  /** Runs on the UI thread after every half step (re-blends the stars). */
  onStep: () => void;
  onTick: () => void;
  onRelease: () => void;
};

/**
 * One "Rate the details" row: icon, label, a white slider that snaps to half steps with a tick,
 * and a small rolling number. Untouched sliders sit dimmed at the left and don't count.
 */
export function DetailSlider({ icon, label, value, onStep, onTick, onRelease }: Props) {
  const width = useSharedValue(0);
  const pressed = useSharedValue(0);

  const set = (x: number) => {
    'worklet';
    const v = stepAt(x, width.value);
    if (v === value.value) return;
    value.set(v);
    onStep();
    scheduleOnRN(onTick);
  };
  const pan = usePanGesture({
    activeOffsetX: [-3, 3],
    failOffsetY: [-10, 10],
    onActivate: (e) => { 'worklet'; pressed.set(withSpring(1, { damping: 22, stiffness: 400 })); set(e.x); },
    onUpdate: (e) => { 'worklet'; set(e.x); },
    onDeactivate: () => { 'worklet'; pressed.set(withSpring(0, { damping: 22, stiffness: 400 })); scheduleOnRN(onRelease); },
  });
  const tap = useTapGesture({ onActivate: (e) => { 'worklet'; set(e.x); scheduleOnRN(onRelease); } });
  const gesture = useCompetingGestures(pan, tap);

  const pos = useAnimatedStyle(() => {
    const t = value.value > 0 ? (value.value - 0.5) / 4.5 : 0;
    return { transform: [{ translateX: withTiming(t * (width.value - THUMB), MOVE) }] };
  });
  const thumb = useAnimatedStyle(() => ({
    opacity: withTiming(value.value > 0 ? 1 : 0.45, MOVE),
    transform: [{ scale: 1 + pressed.value * 0.18 }],
  }));
  const fill = useAnimatedStyle(() => {
    const t = value.value > 0 ? (value.value - 0.5) / 4.5 : 0;
    return { width: withTiming(value.value > 0 ? THUMB / 2 + t * (width.value - THUMB) : 0, MOVE) };
  });

  return (
    <View style={styles.row} accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const next = Math.min(5, Math.max(0.5, (value.value || 0) + (e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)));
        value.set(next);
        onStep();
        onRelease();
      }}>
      <View style={styles.icon}><SymbolView name={icon} size={17} tintColor={colors.text} /></View>
      <Text style={styles.label} numberOfLines={1}>{label}</Text>
      <GestureHandlerRootView style={styles.trackHit}>
        <GestureDetector gesture={gesture}>
          <View style={styles.trackHit} onLayout={(e) => width.set(e.nativeEvent.layout.width)}>
            <View style={styles.track} />
            <Animated.View style={[styles.fill, fill]} />
            <Animated.View style={[styles.thumbWrap, pos]}>
              <Animated.View style={[styles.thumb, thumb]} />
            </Animated.View>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
      <View style={styles.value}><RollingNumber value={value} size={16} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  label: { ...type.subheadline, color: colors.text, width: 104 },
  trackHit: { flex: 1, height: ROW, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.fill },
  fill: { position: 'absolute', left: 0, height: 4, borderRadius: 2, backgroundColor: colors.primaryFill },
  thumbWrap: { position: 'absolute', left: 0, width: THUMB, height: THUMB },
  thumb: {
    width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: colors.primaryFill,
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  value: { width: 30, alignItems: 'flex-end' },
});
