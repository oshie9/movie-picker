import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { colors } from '@/constants/theme';

import { SearchResults } from './search-results';

/**
 * The Search tab: find a film to open, rate or add to your list. Uses the native iOS search
 * field, which iOS 26 places at the bottom of the screen inside the search tab.
 */
export function SearchScreen() {
  const [query, setQuery] = useState('');

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: 'Films to log or rate',
            onChangeText: (e) => setQuery(e.nativeEvent.text),
            onCancelButtonPress: () => setQuery(''),
            autoCapitalize: 'none',
            hideWhenScrolling: false,
          },
        }}
      />
      {query.trim().length >= 2 ? (
        <SearchResults query={query} />
      ) : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardDismissMode="on-drag" contentContainerStyle={styles.hint}>
          <Text style={styles.hintTitle}>Find a film</Text>
          <Text style={styles.hintText}>Search by title to rate it, mark it watched or add it to your watchlist.</Text>
        </ScrollView>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  hint: { padding: 32, paddingTop: 48, alignItems: 'center', gap: 8 },
  hintTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  hintText: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', lineHeight: 21 },
});
