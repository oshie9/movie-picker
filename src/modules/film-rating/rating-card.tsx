import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { colors, haptics, radius, space, spring, timing, type } from '@/design';
import type { RatingDetails } from '@/lib/types';
import { useFilmPageSettings } from '@/modules/film-core';

import { average } from './blend';
import { DetailsPanel } from './details-panel';
import { StarSlider } from './star-slider';

type Props = {
  value: number | null;
  details?: RatingDetails | null;
  /** Saves the final rating and, when the detail sliders were used, their scores. */
  onRate: (rating: number, details: RatingDetails | null) => void;
  /** Rendered under the stars (the Reviews module's review row). */
  children?: ReactNode;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * "Your Rating": white stars you tap or slide across (your gut call), and a collapsed "Rate the
 * details" panel whose sliders nudge the stars live (70% gut, 30% sliders). Lifting the finger
 * pulses the stars with a firm haptic and slides in a "Logged" check; 5 stars gets a wave,
 * a shimmer sweep and a double haptic. Settings > Film Page can turn each part off.
 */
export function RatingCard({ value, details, onRate, children }: Props) {
  const settings = useFilmPageSettings();
  const live = useSharedValue(value ?? 0);
  const gut = useSharedValue(details?.gut ?? value ?? 0);
  const story = useSharedValue(details?.story ?? 0);
  const acting = useSharedValue(details?.acting ?? 0);
  const cinematography = useSharedValue(details?.cinematography ?? 0);
  const sound = useSharedValue(details?.sound ?? 0);
  const useDetails = settings.ratingDetails;
  const avg = useSharedValue(useDetails ? average(story.value, acting.value, cinematography.value, sound.value) : 0);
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
  useEffect(() => {
    if (!useDetails) avg.set(0);
    else avg.set(average(story.value, acting.value, cinematography.value, sound.value));
  }, [useDetails, avg, story, acting, cinematography, sound]);
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  const scoresNow = (): Omit<RatingDetails, 'gut'> => {
    const out: Omit<RatingDetails, 'gut'> = {};
    if (story.value > 0) out.story = story.value;
    if (acting.value > 0) out.acting = acting.value;
    if (cinematography.value > 0) out.cinematography = cinematography.value;
    if (sound.value > 0) out.sound = sound.value;
    return out;
  };
  const save = (final: number, scores: Omit<RatingDetails, 'gut'>) => {
    const has = Object.keys(scores).length > 0;
    onRate(final, has ? { gut: gut.value > 0 ? gut.value : null, ...scores } : details ? { ...details, gut: gut.value || null } : null);
  };
  const showLogged = () => {
    if (!settings.ratingEffects) return;
    logged.set(withSpring(1, spring.gentle));
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => logged.set(withTiming(0, timing.page)), 1800);
  };

  const onRelease = async (g: number, final: number) => {
    gut.set(g);
    save(final, scoresNow());
    AccessibilityInfo.announceForAccessibility(`Rated ${final} stars`);
    showLogged();
    if (final === 5 && settings.ratingEffects) {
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

  const onDetails = (scores: Omit<RatingDetails, 'gut'>, final: number) => {
    if (final <= 0) return;
    save(final, scores);
    showLogged();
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

      <View accessible accessibilityRole="adjustable" accessibilityLabel="Your rating"
        accessibilityValue={{ text: value ? `${value} out of 5 stars` : 'Not rated' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const step = e.nativeEvent.actionName === 'increment' ? 0.5 : -0.5;
          const next = Math.min(5, Math.max(0.5, (value ?? 0) + step));
          live.set(next);
          gut.set(next);
          save(next, scoresNow());
        }}>
        <StarSlider value={live} active={active} celebrate={celebrate} pulse={pulse} glow={glow} five={five} avg={avg}
          slide={settings.slideToRate} effects={settings.ratingEffects}
          onTick={settings.slideHaptics ? haptics.select : noop} onRelease={onRelease} />
      </View>

      <Text style={styles.hint}>{settings.slideToRate ? 'Slide or tap to rate' : 'Tap the left half of a star for a half rating'}</Text>

      {useDetails ? (
        <View style={styles.details}>
          <DetailsPanel scores={{ story, acting, cinematography, sound }} avg={avg} gut={gut} live={live} onSave={onDetails} />
        </View>
      ) : null}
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
  details: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator, marginTop: 4, paddingTop: 4 },
});
