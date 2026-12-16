import type { TextStyle } from 'react-native';

import { colors } from './tokens';

/**
 * The type scale. Every page uses SF Pro (the iPhone system font, the one Apple TV uses): leave
 * `fontFamily` unset. Sizes follow Apple's iOS text styles, plus a few cinematic extras.
 * Use these instead of setting fontSize/fontWeight by hand: `<Text style={type.headline}>`.
 */
export const type = {
  /** Film titles on banners when there is no title logo. */
  display: { fontSize: 40, lineHeight: 44, fontWeight: '800', letterSpacing: -0.8, color: colors.text },
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.4, color: colors.text },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 0.4, color: colors.text },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3, color: colors.text },
  /** Row titles on Home ("Top Picks for You"), section headers. */
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '700', letterSpacing: -0.4, color: colors.text },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.4, color: colors.text },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.4, color: colors.text },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.3, color: colors.text },
  subheadline: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.2, color: colors.textSecondary },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.1, color: colors.textSecondary },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.textSecondary },
  /** Small caps label above a title: "BECAUSE YOU WATCHED", "LOGLINE · FROM IMDB". */
  eyebrow: { fontSize: 11, lineHeight: 13, fontWeight: '700', letterSpacing: 1.5, color: colors.textSecondary },
  /** Text on a button. */
  button: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.4 },
  /** Big numbers (counts, stats). */
  number: { fontSize: 76, lineHeight: 82, fontWeight: '700', fontVariant: ['tabular-nums'], color: colors.text },
} satisfies Record<string, TextStyle>;

export type TypeStyle = keyof typeof type;
