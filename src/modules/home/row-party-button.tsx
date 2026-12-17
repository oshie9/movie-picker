import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text } from 'react-native';

import { colors, PressableScale, radius, type } from '@/design';

/** Small "Party" capsule in a row's header: starts a party with that row's films in one tap. */
export function RowPartyButton({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <PressableScale onPress={onPress} haptic="press" hitSlop={8} style={styles.pill}
      accessibilityRole="button" accessibilityLabel={`Start a party with ${label}`}>
      <SymbolView name="person.3.fill" size={13} tintColor={colors.accent} />
      <Text style={styles.text}>Party</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 11,
    borderRadius: radius.pill, backgroundColor: colors.fill, marginBottom: 1,
  },
  text: { ...type.footnote, fontWeight: '600', color: colors.text },
});
