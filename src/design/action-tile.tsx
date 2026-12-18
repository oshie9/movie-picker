import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import type { HapticKind } from './haptics';
import { PressableScale } from './pressable-scale';
import { colors, radius } from './tokens';
import { type } from './type';

/** Tile height. Square icon-only tiles (the heart) use it as their width too. */
export const ACTION_TILE_HEIGHT = 58;

type Props = {
  /** Small label under the icon. Leave out for an icon-only square tile. */
  title?: string;
  icon?: SFSymbol;
  /** Custom art in place of the symbol (a service logo). About 20pt. */
  art?: ReactNode;
  /** Filled warm white (Watched when logged). */
  active?: boolean;
  /** Icon colour when not active (the heart's pink). */
  tint?: string;
  onPress?: () => void;
  haptic?: HapticKind | null;
  accessibilityLabel?: string;
  selected?: boolean;
  /** Share of the row when stretching (1 = equal). A longer label can take a little more. */
  grow?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Apple contact-card style action: icon over a short label in a rounded tile. Several sit side by
 * side in one row (film page: Watched, Watchlist, Where to Watch, heart). Tiles stretch equally;
 * an icon-only tile is square. The icon pops in with a spring when it changes.
 */
export function ActionTile({ title, icon, art, active, tint, onPress, haptic = 'press', accessibilityLabel, selected, grow, style }: Props) {
  const fg = active ? colors.onPrimary : colors.text;
  return (
    <PressableScale onPress={onPress} haptic={haptic} accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title} accessibilityState={{ selected }}
      style={[styles.tile, title ? styles.flex : styles.square, { backgroundColor: active ? colors.primaryFill : colors.surfaceRaised }, title && grow ? { flex: grow } : null, style]}>
      <Animated.View key={icon ?? 'art'} entering={ZoomIn.springify().damping(14).stiffness(300)} style={styles.icon}>
        {art ?? (icon ? <SymbolView name={icon} size={title ? 19 : 21} weight="semibold" tintColor={active ? fg : tint ?? fg} /> : null)}
      </Animated.View>
      {title ? (
        <View style={styles.labelBox}>
          <Text style={[styles.label, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}>{title}</Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tile: { height: ACTION_TILE_HEIGHT, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 5, overflow: 'hidden' },
  flex: { flex: 1, paddingHorizontal: 4 },
  square: { width: ACTION_TILE_HEIGHT },
  icon: { height: 22, alignItems: 'center', justifyContent: 'center' },
  labelBox: { alignSelf: 'stretch', alignItems: 'center' },
  label: { ...type.caption, letterSpacing: -0.1 },
});
