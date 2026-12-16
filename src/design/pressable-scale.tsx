import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics, type HapticKind } from './haptics';
import { PRESS_SCALE, spring } from './motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Haptic on press. Default `tap`; pass `null` for none. */
  haptic?: HapticKind | null;
  /** How far it shrinks while held. Default 0.96. */
  scale?: number;
};

/**
 * The app's one way to make something tappable: it squeezes on a spring while held (like Party's
 * cards and Apple TV tiles) and gives a haptic on press.
 * Don't wrap it in `<Link asChild>` (it loses its style in release builds); use `router.push` in onPress.
 */
export function PressableScale({ style, children, haptic = 'tap', scale = PRESS_SCALE, onPressIn, onPressOut, onPress, disabled, ...rest }: Props) {
  const s = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => { s.set(withSpring(scale, spring.press)); onPressIn?.(e); }}
      onPressOut={(e) => { s.set(withSpring(1, spring.press)); onPressOut?.(e); }}
      onPress={(e) => { if (haptic) haptics[haptic](); onPress?.(e); }}
      style={[style, animated, disabled && { opacity: 0.45 }]}
    >
      {children}
    </AnimatedPressable>
  );
}
