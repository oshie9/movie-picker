import { SymbolView, type SFSymbol } from 'expo-symbols';
import { ActivityIndicator, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { GlassSurface } from './glass';
import type { HapticKind } from './haptics';
import { PressableScale } from './pressable-scale';
import { colors, radius, size } from './tokens';
import { type } from './type';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'onArt' | 'glass' | 'plain';

type Props = {
  title: string;
  onPress?: () => void;
  /**
   * primary: warm white pill, dark text. The main action on a page (Apple TV "Play"-style).
   * accent: amber pill. The one big "go" moment (Start Party, Lock It In).
   * secondary: grey pill on plain backgrounds. onArt: see-through pill on top of artwork.
   * glass: frosted pill over busy artwork. plain: amber text only.
   */
  variant?: ButtonVariant;
  icon?: SFSymbol;
  busy?: boolean;
  disabled?: boolean;
  /** Stretch to fill the row (two buttons side by side). */
  flex?: boolean;
  haptic?: HapticKind | null;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

const FG: Record<ButtonVariant, string> = {
  primary: colors.onPrimary, accent: colors.onAccent, secondary: colors.text, onArt: colors.text, glass: colors.text, plain: colors.accent,
};
const BG: Record<ButtonVariant, string | undefined> = {
  primary: colors.primaryFill, accent: colors.accent, secondary: colors.surfaceRaised, onArt: colors.fillOnArt, glass: undefined, plain: undefined,
};

/** The app's button. Same height, shape, type, press spring and haptic on every page. */
export function Button({ title, onPress, variant = 'primary', icon, busy, disabled, flex, haptic = 'press', style, accessibilityLabel }: Props) {
  const fg = FG[variant];
  const content = busy ? (
    <ActivityIndicator color={fg} />
  ) : (
    <>
      {icon ? <SymbolView name={icon} size={17} weight="semibold" tintColor={fg} /> : null}
      <Text style={[type.button, { color: fg }]} numberOfLines={1}>{title}</Text>
    </>
  );
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || busy}
      haptic={haptic}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={[styles.base, variant === 'plain' && styles.plain, { backgroundColor: BG[variant] }, flex && styles.flex, style]}
    >
      {variant === 'glass' ? <GlassSurface style={[StyleSheet.absoluteFill, styles.pill]} /> : null}
      {content}
    </PressableScale>
  );
}

/** Round icon button: frosted glass by default (Party's ✕), or a solid fill. */
export function IconButton({ icon, onPress, accessibilityLabel, glass = true, size: s = size.iconButton, haptic = 'press', tint = colors.text, selected, disabled, style }: {
  icon: SFSymbol;
  /** Dims to 45% and ignores taps. */
  disabled?: boolean;
  tint?: string;
  selected?: boolean;
  onPress?: () => void;
  accessibilityLabel: string;
  glass?: boolean;
  size?: number;
  haptic?: HapticKind | null;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PressableScale onPress={onPress} haptic={haptic} hitSlop={10} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled: !!disabled }}
      style={[styles.icon, { width: s, height: s, borderRadius: s / 2 }, !glass && { backgroundColor: colors.fill }, style]}>
      {glass ? <GlassSurface style={[StyleSheet.absoluteFill, { borderRadius: s / 2 }]} /> : null}
      <SymbolView name={icon} size={Math.round(s * 0.4)} weight="bold" tintColor={tint} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    height: size.button, borderRadius: radius.pill, paddingHorizontal: 22, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  pill: { borderRadius: radius.pill },
  plain: { height: 44, paddingHorizontal: 12 },
  flex: { flex: 1 },
  icon: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
