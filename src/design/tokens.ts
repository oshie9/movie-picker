import { colors as baseColors, radius as baseRadius, space } from '@/constants/theme';

/**
 * Colours for every page. Builds on `@/constants/theme` (kept for older imports) and adds the
 * iOS system values Party and Home already use, so nobody hand-types an rgba again.
 */
export const colors = {
  ...baseColors,
  /** Room behind cinematic pages (swipe, reveal). A touch darker than `background`. */
  backgroundDeep: '#08080A',
  /** iOS fill for small round buttons and tracks. */
  fill: 'rgba(118,118,128,0.24)',
  /** Translucent pill on top of artwork (Home banner "+ Watchlist"). */
  fillOnArt: 'rgba(255,255,255,0.16)',
  /** Hairline between rows in a list group. */
  separator: 'rgba(84,84,88,0.65)',
  /** Hairline edge on glass. */
  glassEdge: 'rgba(255,255,255,0.16)',
  /** Warm white for primary pills (Party and Home). Text on it is `onPrimary`. */
  primaryFill: '#F4EFE6',
  onPrimary: '#111111',
  /** Inactive page dots and the like. */
  quaternary: 'rgba(235,235,245,0.3)',
  /** Body copy on top of artwork (loglines, meta rows). */
  textOnArt: '#E4E4E8',
  metaOnArt: '#D1D1D6',
  success: '#30D158',
  danger: '#FF453A',
  love: '#FF375F',
  /** Warm light used for glows and rims. */
  warmLight: '#FFC978',
  /** Thin warm border on a lit card. */
  rim: 'rgba(255,226,180,0.8)',
  /** Laurels, pedestals, awards. */
  gold: '#E8B96A',
} as const;

export { space };

export const radius = {
  ...baseRadius,
  /** Big primary buttons that are not pills (Party setup). */
  button: 14,
  /** Posters. */
  poster: baseRadius.md,
} as const;

/** Standard heights so buttons and rows line up across pages. */
export const size = {
  button: 50,
  buttonSmall: 36,
  row: 50,
  /** Round glass icon button. */
  iconButton: 36,
  /** Page side margin. */
  gutter: space.xl,
} as const;

/** Soft shadows. On a dark app these read as glow and depth more than shadow. */
export const shadow = {
  card: { shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 26, shadowOffset: { width: 0, height: 14 } },
  /** Party's lit-card look: warm glow plus `borderWidth: 1.3, borderColor: colors.rim`. */
  rim: { shadowColor: '#FFC978', shadowOpacity: 0.85, shadowRadius: 24, shadowOffset: { width: 0, height: 0 } },
  glow: (color: string = colors.warmLight, strength = 0.5) => ({
    shadowColor: color, shadowOpacity: strength, shadowRadius: 34, shadowOffset: { width: 0, height: 0 },
  }),
} as const;
