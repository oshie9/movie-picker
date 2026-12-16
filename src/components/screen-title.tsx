import { StyleSheet, Text } from 'react-native';

import { colors } from '@/constants/theme';

export function ScreenTitle({ children }: { children: string }) {
  return <Text style={styles.title} accessibilityRole="header">{children}</Text>;
}

const styles = StyleSheet.create({
  title: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
});
