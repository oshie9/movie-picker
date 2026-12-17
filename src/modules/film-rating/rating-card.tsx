import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { colors, haptics, radius, space, spring, timing, type } from '@/design';
import { useFilmPageSettings } from '@/modules/film-core';

import { RollingNumber } from './rolling-number';
import { StarSlider } from './star-slider';

type Props = {
  value: number | null;
  onRate: (rating: number) => void;
  /** Rendered under the stars (the Reviews module's review row). */
  children?: ReactNode;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * "Your Rating": a big rolling number over five stars you tap or slide across. Lifting the finger
 * pulses the stars with a firm haptic and slides in a "Logged" check; 5 stars gets a gold wave,
 * a shimmer sweep and a double haptic. Settings > Film Page can turn sliding, ticks and effects off.
 */
export function RatingCard({ value, onRate, children }: Props) {
  const settings = useFilmPageSettings();
  const live = useSharedValue(value ?? 0);
  const active = useSharedValue(0);
  const celebrate = useSharedValue(0);
  const pulse = useSharedValue(1);
  const glow = useSharedValue(0);
  const five = useSharedValue(value === 5 ? 1 : 0);
  const logged = useSharedValue(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Follow the saved rating (another screen, a restore) when no finger is on the stars.
  useEffect(() => {
    if (active.value === 0) live.set(value ?? 0);
  }, [value, live, active]);
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  const onRelease = async (v: number) => {
    if (v !== value) onRate(v);
    AccessibilityInfo.announceForAccessibility(`Rated ${v} stars`);
    if (settings.ratingEffects) {
      logged.set(withSpring(1, spring.gentle));
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => logged.set(withTiming(0, timing.page)), 1800);
    }
    if (v === 5 && settings.ratingEffects) {
      // Two heavy beats in time with the star wave, then a soft "done" as the shimmer clears.
      haptics.thud();
      await wait(110);
      haptics.thud();
      await wait(330);
      haptics.success();
    } else {
      haptics.commit();
    }
  };

  const loggedStyle = useAnimatedStyle(() => ({
    opacity: logged.value,
    transform: [{ translateX: (1 - logged.value) * 14 }, { scale: 0.9 + logged.value * 0.1 }],
  }));

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={type.headline}>Your Rating</Text>
        <Animated.View style={[styles.logged, loggedStyle]} accessibilityElementsHidden>
          <SymbolView name="checkmark.circle.fill" size={15} tintColor={colors.success} />
          <Text style={styles.loggedText}>Logged</Text>
        </Animated.View>
      </View>

      <RollingNumber value={live} active={active} five={five} />

      <View accessible accessibilityRole="adjustable" accessibilityLabel="Your rating"
        accessibilityValue={{ text: value ? `${value} out of 5 stars` : 'Not rated' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const step = e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5;
          const next = Math.min(5, Math.max(0.5, (value ?? 0) + step));
          live.set(next);
          onRate(next);
        }}>
        <StarSlider value={live} active={active} celebrate={celebrate} pulse={pulse} glow={glow} five={five}
          slide={settings.slideToRate} effects={settings.ratingEffects}
          onTick={settings.slideHaptics ? haptics.select : noop} onRelease={onRelease} />
      </View>

      <Text style={styles.hint}>{settings.slideToRate ? 'Slide or tap to rate' : 'Tap the left half of a star for a half rating'}</Text>
      {children}
    </View>
  );
}

function noop() {}

const styles = StyleSheet.create({
  card: { marginTop: space.lg, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logged: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 9, height: 24 },
  loggedText: { ...type.footnote, fontWeight: '600', color: colors.text },
  hint: { ...type.footnote, fontSize: 12, textAlign: 'center' },
});
