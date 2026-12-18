import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from '@/design';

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

/**
 * The finale's main control: a large warm-white pill. Press and hold, and a gold sweep fills it from
 * the left while the phone drumrolls; let go early and it drains back. Same feel as HoldButton.
 */
export function HoldPill({ label, hint, onComplete }: { label: string; hint?: string; onComplete: () => void }) {
  const [progress] = useState(() => new Animated.Value(0));
  const [press] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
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
    Animated.spring(press, { toValue: 1, useNativeDriver: true, damping: 36, stiffness: 320, overshootClamping: true }).start();
    progress.stopAnimation((value) => {
      const left = (1 - value) * HOLD_MS;
      timers.current = TICKS.filter((tick) => tick.at >= value).map((tick) =>
        setTimeout(() => Haptics.impactAsync(tick.style), (tick.at - value) * HOLD_MS));
      Animated.timing(progress, { toValue: 1, duration: left, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => {
        if (!finished || done.current) return;
        done.current = true;
        clearTimers();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onComplete();
      });
    });
  };

  const cancel = () => {
    if (done.current) return;
    clearTimers();
    progress.stopAnimation();
    Animated.spring(press, { toValue: 0, useNativeDriver: true, damping: 36, stiffness: 320, overshootClamping: true }).start();
    Animated.timing(progress, { toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };

  const scale = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] });
  const sweep = progress.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] });
  const glow = progress.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.9] });

  return (
    <View style={pill.wrap}>
      <Pressable onPressIn={start} onPressOut={cancel} accessibilityRole="button" accessibilityLabel={label}
        accessibilityHint="Press and hold" accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => { done.current = true; onComplete(); }} style={{ alignSelf: 'stretch' }}>
        <Animated.View style={[pill.button, { transform: [{ scale }] }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <Animated.View style={[pill.glow, { opacity: glow }]} />
          <View style={pill.face}>
            <Animated.View style={[pill.sweep, { transform: [{ translateX: sweep }] }]} />
            <SymbolView name="lock.fill" size={17} weight="semibold" tintColor={colors.onPrimary} />
            <Text style={pill.label}>{label}</Text>
          </View>
        </Animated.View>
      </Pressable>
      {hint ? <Text style={pill.hint}>{hint}</Text> : null}
    </View>
  );
}

const pill = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center', gap: 8 },
  button: { height: 58 },
  glow: {
    ...StyleSheet.absoluteFill, borderRadius: 29, backgroundColor: colors.primaryFill,
    shadowColor: colors.warmLight, shadowOpacity: 1, shadowRadius: 22, shadowOffset: { width: 0, height: 0 },
  },
  face: {
    flex: 1, borderRadius: 29, overflow: 'hidden', backgroundColor: colors.primaryFill,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  sweep: { ...StyleSheet.absoluteFill, backgroundColor: colors.gold },
  label: { fontSize: 17, fontWeight: '600', color: colors.onPrimary, letterSpacing: -0.2 },
  hint: { fontSize: 13, color: colors.textTertiary },
});

/**
 * The tap-to-commit version of HoldPill ("Lock It"): the same warm-white pill, no hold. Pressing it
 * gives a light tick and sinks it a touch while its warm glow comes up; letting go thuds, flashes the
 * glow gold and commits once. Calm, overdamped motion only (no bounce).
 */
export function LockPill({ label = 'Lock It', onPress, disabled }: { label?: string; onPress: () => void; disabled?: boolean }) {
  const [press] = useState(() => new Animated.Value(0));
  const [flash] = useState(() => new Animated.Value(0));
  const done = useRef(false);
  const calm = { useNativeDriver: true, damping: 30, stiffness: 300, overshootClamping: true } as const;

  const down = () => {
    if (done.current || disabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.spring(press, { toValue: 1, ...calm }).start();
  };
  const up = () => Animated.spring(press, { toValue: 0, ...calm }).start();
  const fire = () => {
    if (done.current || disabled) return;
    done.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 120);
    Animated.timing(flash, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    onPress();
  };

  const scale = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] });
  const glow = Animated.add(press.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.7] }), flash.interpolate({ inputRange: [0, 1], outputRange: [0, 0.3] }));
  const gold = flash.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

  return (
    <View style={pill.wrap}>
      <Pressable onPressIn={down} onPressOut={up} onPress={fire} disabled={disabled} accessibilityRole="button"
        accessibilityLabel={label} style={{ alignSelf: 'stretch' }}>
        <Animated.View style={[pill.button, { transform: [{ scale }] }]}>
          <Animated.View style={[pill.glow, { opacity: glow }]} />
          <View style={pill.face}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.gold, opacity: gold }]} />
            <SymbolView name="lock.fill" size={17} weight="semibold" tintColor={colors.onPrimary} />
            <Text style={pill.label}>{label}</Text>
          </View>
        </Animated.View>
      </Pressable>
    </View>
  );
}
