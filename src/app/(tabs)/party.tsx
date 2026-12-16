import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenTitle } from '@/components/screen-title';
import { colors, space } from '@/constants/theme';

export default function Party() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.lg }]}>
      <ScreenTitle>Party</ScreenTitle>
      <Text style={styles.text}>
        Coming soon. Start a party with friends, choose whose watch history counts, and swipe to pick tonight’s film.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: space.xl },
  text: { color: colors.textSecondary, fontSize: 16, lineHeight: 23, marginTop: space.md },
});
