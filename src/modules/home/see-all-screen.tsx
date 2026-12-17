import { Stack, useLocalSearchParams } from 'expo-router';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, space } from '@/constants/theme';

import { Poster } from './poster';
import { PosterMenuProvider, usePosterMenu } from './poster-menu';
import { getFeedRow } from './use-home-feed';

const COLUMNS = 3;

/** "See All" for a Home row: the full list as a poster grid. */
export function HomeRowScreen() {
  return <PosterMenuProvider><RowGrid /></PosterMenuProvider>;
}

function RowGrid() {
  const menu = usePosterMenu();
  const { row: rowId } = useLocalSearchParams<{ row: string }>();
  const { width } = useWindowDimensions();
  const row = getFeedRow(rowId);
  const tile = (width - space.xl * 2 - space.md * (COLUMNS - 1)) / COLUMNS;
  const title = row ? (row.eyebrow ? `Because you watched ${row.title}` : row.title) : '';

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
        }}
      />
      {row ? (
        <FlatList
          style={styles.screen}
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          data={row.films}
          numColumns={COLUMNS}
          columnWrapperStyle={{ gap: space.md }}
          keyExtractor={(f) => String(f.tmdbId)}
          renderItem={({ item }) => (
            <Poster tmdbId={item.tmdbId} title={item.title} poster={item.poster} width={tile}
              caption={item.outside ? 'Something different' : row.caption === 'because' && item.because ? `Like ${item.because.title}` : item.year}
              onLongPress={menu ? () => menu.open(item) : undefined} />
          )}
        />
      ) : (
        <View style={[styles.screen, styles.center]}>
          <Text style={styles.muted}>This list has expired. Go back to Home to refresh it.</Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, gap: space.lg },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  muted: { color: colors.textSecondary, fontSize: 15, textAlign: 'center' },
});
