import { SymbolView } from 'expo-symbols';
import { Children, Fragment, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { HapticKind } from './haptics';
import { PressableScale } from './pressable-scale';
import { colors, radius, size, space } from './tokens';
import { type } from './type';

/** iOS inset-grouped list card (Settings, Party setup). Puts hairlines between its rows. */
export function ListGroup({ children, header, footer, style }: { children: ReactNode; header?: string; footer?: string; style?: StyleProp<ViewStyle> }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={style}>
      {header ? <Text style={[type.footnote, styles.header]}>{header.toUpperCase()}</Text> : null}
      <View style={styles.group}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? <View style={styles.separator} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? <Text style={[type.footnote, styles.footer]}>{footer}</Text> : null}
    </View>
  );
}

type RowProps = {
  title: string;
  subtitle?: string;
  /** Left side: a poster thumb, avatar or icon. */
  leading?: ReactNode;
  /** Right side: a value, tag, switch. A chevron is shown when there is onPress and no trailing. */
  trailing?: ReactNode;
  onPress?: () => void;
  haptic?: HapticKind | null;
  accessibilityLabel?: string;
};

/** One row: optional leading art, title + subtitle, trailing value or chevron. Works inside ListGroup or on its own. */
export function ListRow({ title, subtitle, leading, trailing, onPress, haptic = 'tap', accessibilityLabel }: RowProps) {
  const body = (
    <>
      {leading}
      <View style={styles.text}>
        <Text style={type.body} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={type.footnote} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {trailing ?? (onPress ? <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textTertiary} /> : null)}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <PressableScale onPress={onPress} haptic={haptic} scale={0.98} style={styles.row}
      accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title}>
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.lg, marginBottom: 6 },
  footer: { paddingHorizontal: space.lg, marginTop: 6 },
  group: { backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.separator, marginLeft: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 10, minHeight: size.row },
  text: { flex: 1, gap: 2 },
});
