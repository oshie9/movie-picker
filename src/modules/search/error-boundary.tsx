import type { ErrorBoundaryProps } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, space, type } from '@/design';

/**
 * Safety net for the Search tab: if anything on the page crashes, show a calm message with
 * Try Again instead of a red screen. Route files re-export it as `ErrorBoundary`.
 */
export function SearchErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.page}>
      <Text style={type.headline}>Search hit a snag</Text>
      <Text style={[type.subheadline, styles.center]}>Something went wrong showing results.</Text>
      <View style={styles.action}>
        <Button title="Try Again" variant="secondary" onPress={retry} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, padding: space.xl, backgroundColor: colors.background },
  center: { textAlign: 'center' },
  action: { marginTop: space.md, alignSelf: 'stretch' },
});
