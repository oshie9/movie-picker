import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { type } from '@/design';

import { SearchResults } from './search-results';

/**
 * The Search tab: find a film to open, rate or add to your list. Uses the native iOS search
 * field, pinned under the large title (Search is a regular tab in the bar, not the floating
 * iOS 26 search tab), and focused when the tab first opens.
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
            placement: 'stacked',
            autoFocus: true,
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
  hintTitle: type.title3,
  hintText: { ...type.subheadline, textAlign: 'center' },
});
