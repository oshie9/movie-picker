import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from '@/constants/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 88;
const STROKE = 4;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
const HOLD_MS = 1400;

/** Haptic ticks that come faster and firmer as the ring fills, like a drumroll. */
const TICKS: { at: number; style: Haptics.ImpactFeedbackStyle }[] = [
  { at: 0.0, style: Haptics.ImpactFeedbackStyle.Soft },
  { at: 0.22, style: Haptics.ImpactFeedbackStyle.Light },
  { at: 0.4, style: Haptics.ImpactFeedbackStyle.Light },
  { at: 0.54, style: Haptics.ImpactFeedbackStyle.Light },
  { at: 0.65, style: Haptics.ImpactFeedbackStyle.Medium },
  { at: 0.74, style: Haptics.ImpactFeedbackStyle.Medium },
  { at: 0.81, style: Haptics.ImpactFeedbackStyle.Medium },
  { at: 0.87, style: Haptics.ImpactFeedbackStyle.Rigid },
  { at: 0.92, style: Haptics.ImpactFeedbackStyle.Rigid },
  { at: 0.96, style: Haptics.ImpactFeedbackStyle.Heavy },
];

/**
 * Press and hold to commit. A ring fills around the lock while the phone ticks faster and harder;
 * let go early and it springs back. Self-contained: remove it and use any button in its place.
 */
export function HoldButton({ label, onComplete }: { label: string; onComplete: () => void }) {
  const [progress] = useState(() => new Animated.Value(0));
  const [press] = useState(() => new Animated.Value(0));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const done = useRef(false);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const start = () => {
    if (done.current) return;
    clearTimers();
    Animated.spring(press, { toValue: 1, useNativeDriver: true, damping: 14, stiffness: 300 }).start();
    // Pick up from wherever the ring is, so a quick re-press doesn't start over.
    progress.stopAnimation((value) => {
      const left = (1 - value) * HOLD_MS;
      timers.current = TICKS.filter((tick) => tick.at >= value).map((tick) =>
        setTimeout(() => Haptics.impactAsync(tick.style), (tick.at - value) * HOLD_MS));
      Animated.timing(progress, { toValue: 1, duration: left, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
        if (!finished || done.current) return;
        done.current = true;
        clearTimers();
        onComplete();
      });
    });
  };

  const cancel = () => {
    if (done.current) return;
    clearTimers();
    progress.stopAnimation();
    Animated.spring(press, { toValue: 0, useNativeDriver: true, damping: 14, stiffness: 300 }).start();
    Animated.timing(progress, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  };

  const dashOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [CIRCUMFERENCE, 0] });
  const scale = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.92] });
  const glow = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] });

  return (
    <View style={styles.wrap}>
      <Pressable onPressIn={start} onPressOut={cancel} accessibilityRole="button" accessibilityLabel={label}
        accessibilityHint="Press and hold" accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => { done.current = true; onComplete(); }}>
        <Animated.View style={[styles.button, { transform: [{ scale }] }]}>
          <Animated.View style={[styles.glow, { opacity: glow }]} />
          <View style={styles.face}>
            <BlurView intensity={40} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
            <SymbolView name="lock.fill" size={28} tintColor={colors.text} />
          </View>
          <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
            <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke="rgba(255,255,255,0.14)" strokeWidth={STROKE} fill="none" />
            <AnimatedCircle
              cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.accent} strokeWidth={STROKE} fill="none"
              strokeLinecap="round" strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`} strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          </Svg>
        </Animated.View>
      </Pressable>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 10 },
  button: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  glow: {
    position: 'absolute', width: SIZE + 24, height: SIZE + 24, borderRadius: (SIZE + 24) / 2,
    backgroundColor: 'rgba(245,184,61,0.22)',
    shadowColor: colors.accent, shadowOpacity: 1, shadowRadius: 24,
  },
  face: {
    width: SIZE - STROKE * 2 - 6, height: SIZE - STROKE * 2 - 6, borderRadius: SIZE, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  label: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
});
