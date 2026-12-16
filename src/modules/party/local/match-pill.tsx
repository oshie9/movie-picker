import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text } from 'react-native';

import { colors } from '@/constants/theme';

/** One match moment. A new id plays the pill again, even for the same film. */
export type MatchEvent = { id: number; title: string };

/**
 * A quiet "It's a match" capsule that drops in under the status bar, like a Dynamic Island
 * notification, with a soft haptic. It never blocks swiping and leaves on its own.
 * Remove this file and the <MatchPill> line in local-party-screen.tsx to drop it.
 */
export function MatchPill({ event, top }: { event: MatchEvent | null; top: number }) {
  const [t] = useState(() => new Animated.Value(0));
  const id = event?.id;

  useEffect(() => {
    if (id == null) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    t.setValue(0);
    const anim = Animated.sequence([
      Animated.spring(t, { toValue: 1, useNativeDriver: true, damping: 16, stiffness: 240, mass: 0.8 }),
      Animated.delay(1300),
      Animated.timing(t, { toValue: 0, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [id, t]);

  if (!event) return null;
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite"
      style={[styles.wrap, { top, opacity: t, transform: [{ translateY }, { scale }] }]}>
      <BlurView intensity={50} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
      <SymbolView name="heart.circle.fill" size={20} tintColor="#FF375F" type="hierarchical" />
      <Text style={styles.text} numberOfLines={1}>
        It’s a match<Text style={styles.title}>  {event.title}</Text>
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute', alignSelf: 'center', maxWidth: '80%', height: 38, borderRadius: 19, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 10, paddingRight: 16,
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)',
  },
  text: { fontSize: 15, fontWeight: '600', color: colors.text, flexShrink: 1 },
  title: { fontWeight: '400', color: colors.textSecondary },
});
