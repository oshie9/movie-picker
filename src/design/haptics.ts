import * as Haptics from 'expo-haptics';

/**
 * Haptic presets, so the same kind of moment feels the same on every page.
 * They never throw (no-ops where haptics are unavailable).
 */
const safe = (p: Promise<void>) => { p.catch(() => {}); };

export const haptics = {
  /** Picking from a set: filter pills, sort menu, steppers, setup steps. */
  select: () => safe(Haptics.selectionAsync()),
  /** Opening something: poster tap, card tap. */
  tap: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  /** A button that does something (add to watchlist, swipe button). */
  press: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** A firm commit: lock in, card thrown. */
  commit: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Something lands heavily (winner on the pedestal). */
  thud: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  /** It worked: match, saved, added. */
  success: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
} as const;

export type HapticKind = keyof typeof haptics;
