import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, haptics, PressableScale, type } from '@/design';
import type { RatingDetails } from '@/lib/types';

import { average, blend } from './blend';
import { DetailSlider } from './detail-slider';

export type DetailKey = 'story' | 'acting' | 'cinematography' | 'sound';
const ROWS: { key: DetailKey; label: string; icon: SFSymbol }[] = [
  { key: 'story', label: 'Story', icon: 'book' },
  { key: 'acting', label: 'Acting', icon: 'theatermasks' },
  { key: 'cinematography', label: 'Cinematography', icon: 'video' },
  { key: 'sound', label: 'Sound', icon: 'waveform' },
];
const OPEN = { damping: 26, stiffness: 240, mass: 1 };

type Props = {
  scores: Record<DetailKey, SharedValue<number>>;
  /** Average of the touched sliders, kept up to date here for the stars to blend with. */
  avg: SharedValue<number>;
  gut: SharedValue<number>;
  /** The stars' live value: re-blended on every slider step. */
  live: SharedValue<number>;
  onSave: (scores: Omit<RatingDetails, 'gut'>, final: number) => void;
};

/**
 * "Rate the details": collapsed under the stars, springs open to four sliders. Every half step
 * re-blends the stars live (70% gut, 30% sliders) with a soft haptic when they change.
 */
export function DetailsPanel({ scores, avg, gut, live, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [height, setHeight] = useState(0);
  const progress = useSharedValue(0);

  const toggle = () => {
    const next = !open;
    if (next) setMounted(true);
    setOpen(next);
    progress.set(withSpring(next ? 1 : 0, OPEN));
  };

  const starsMoved = () => haptics.tap();
  const step = () => {
    'worklet';
    avg.set(average(scores.story.value, scores.acting.value, scores.cinematography.value, scores.sound.value));
    const v = blend(gut.value, avg.value);
    if (v !== live.value) {
      live.set(v);
      scheduleOnRN(starsMoved);
    }
  };
  const save = () => {
    const out: Omit<RatingDetails, 'gut'> = {};
    for (const r of ROWS) if (scores[r.key].value > 0) out[r.key] = scores[r.key].value;
    onSave(out, live.value);
  };

  const body = useAnimatedStyle(() => ({ height: progress.value * height, opacity: progress.value }));
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.value * 180}deg` }] }));

  return (
    <View>
      <PressableScale haptic="select" onPress={toggle} style={styles.header} accessibilityRole="button"
        accessibilityState={{ expanded: open }} accessibilityLabel="Rate the details">
        <Text style={type.headline}>Rate the details</Text>
        <Animated.View style={chevron}>
          <SymbolView name="chevron.down" size={15} weight="semibold" tintColor={colors.textSecondary} />
        </Animated.View>
      </PressableScale>
      <Animated.View style={[styles.clip, body]} pointerEvents={open ? 'auto' : 'none'}>
        {mounted ? (
          <View style={styles.rows} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
            {ROWS.map((r) => (
              <DetailSlider key={r.key} icon={r.icon} label={r.label} value={scores[r.key]}
                onStep={step} onTick={haptics.select} onRelease={save} />
            ))}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 40 },
  clip: { overflow: 'hidden' },
  rows: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 2, paddingBottom: 6, gap: 4 },
});
