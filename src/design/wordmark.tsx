import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { colors } from './tokens';
import { type } from './type';

/**
 * The app's name, "SeenIt": "Seen" in white and "It" in the accent yellow, SF Pro Bold.
 * Defaults to the large-title size, so it sits exactly where the Movies and Party titles do.
 */
export function AppWordmark({ style }: { style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[styles.mark, style]} accessibilityRole="header" accessibilityLabel="SeenIt" numberOfLines={1}>
      Seen<Text style={styles.it}>It</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  mark: { ...type.largeTitle, fontWeight: '700', color: colors.text },
  it: { color: colors.accent },
});
