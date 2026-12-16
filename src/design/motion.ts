import { Easing } from 'react-native-reanimated';

/**
 * Motion presets, taken from Party's swipe and reveal. Use with Reanimated:
 * `withSpring(0.96, spring.press)`, `withTiming(1, timing.page)`.
 */
export const spring = {
  /** Finger-down squeeze on anything tappable. */
  press: { damping: 18, stiffness: 300, mass: 1 },
  /** Cards settling, sheets, things that should land quickly with no wobble. */
  snappy: { damping: 20, stiffness: 260, mass: 1 },
  /** Larger moves (a card flying back, a pass rising). */
  gentle: { damping: 18, stiffness: 210, mass: 1 },
  /** A little bounce for celebrations (match, winner). */
  bouncy: { damping: 14, stiffness: 300, mass: 1 },
} as const;

/** Apple's ease-out curve, used for page slides and fades. */
export const easeOut = Easing.bezier(0.2, 0.8, 0.2, 1);

export const timing = {
  /** Step-to-step slides (Party setup). */
  page: { duration: 320, easing: easeOut },
  /** Fades and small state changes. */
  quick: { duration: 200, easing: easeOut },
  /** Artwork cross-fades and ambient light. */
  ambient: { duration: 600, easing: easeOut },
} as const;

/** How far a pressed control shrinks. */
export const PRESS_SCALE = 0.96;
