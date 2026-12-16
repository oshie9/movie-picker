import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from './tokens';

type Props = {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Blur strength. 40 for controls (Party's ✕ button), 28 for large panels. */
  intensity?: number;
  /** Hairline edge. On by default. */
  edge?: boolean;
};

/**
 * Frosted glass, as on Party's ✕ button and plot sheet: system dark chrome blur with a hairline
 * edge. Give it a borderRadius through `style`; it clips its blur to that shape.
 */
export function GlassSurface({ style, children, intensity = 40, edge = true }: Props) {
  return (
    <View style={[styles.base, edge && styles.edge, style]}>
      <BlurView intensity={intensity} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden' },
  edge: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
});
