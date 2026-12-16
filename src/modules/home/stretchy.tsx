import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/**
 * Apple TV-style stretchy header. Wrap a banner's image (and its gradient) in this, inside an
 * Animated.ScrollView whose scroll offset is `scrollY` (see `useScrollOffset`).
 *
 * Pulling down past the top scales the image up from its top edge so it always fills the gap,
 * instead of showing a hard edge and black. Scrolling up moves it at half speed (soft parallax).
 */
export function StretchyBackdrop({ scrollY, height, children }: {
  scrollY: SharedValue<number>;
  height: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const y = scrollY.value;
    return {
      transform: [
        // Growing by a factor of (1 + pull / height) adds `pull` pixels, half above and half below
        // the centre; shifting up by half the pull keeps the image glued to the top of the screen.
        { translateY: interpolate(y, [-height, 0, height], [-height / 2, 0, height * 0.5], 'clamp') },
        { scale: interpolate(y, [-height, 0, height], [2, 1, 1], { extrapolateLeft: 'extend', extrapolateRight: 'clamp' }) },
      ],
    };
  });
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}
