import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ScrollView, StyleSheet, View } from 'react-native';

import { colors, imageCache, ListGroup, ListRow, radius, size, space } from '@/design';

import { MAX_FAVOURITES, useProfile } from './store';

/** Favourites as a list: tap one to change or remove it, or add another (up to five). */
export function FavouritesScreen() {
  const router = useRouter();
  const { favourites, crowned } = useProfile();
  const pick = (slot: number) => router.push({ pathname: '/profile/pick', params: { mode: 'favourite', slot: String(slot) } });
  return (
    <>
      <Stack.Screen options={{ title: 'Favourites' }} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <ListGroup footer="Up to five films. Hold a poster on your profile to crown your favourite; it moves to the middle.">
          {favourites.map((film, slot) => (
            <ListRow key={film.imdbID}
              title={film.title}
              subtitle={film.imdbID === crowned ? 'Crowned favourite' : undefined}
              onPress={() => pick(slot)}
              leading={
                <View style={styles.thumb}>
                  {film.poster ? <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                </View>
              } />
          ))}
          {favourites.length < MAX_FAVOURITES ? (
            <ListRow title="Add a Film" onPress={() => pick(favourites.length)}
              leading={<View style={styles.thumb}><SymbolView name="plus" size={15} weight="semibold" tintColor={colors.textSecondary} /></View>} />
          ) : null}
        </ListGroup>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: size.gutter, paddingBottom: 48 },
  thumb: {
    width: 36, height: 54, borderRadius: radius.sm / 2, overflow: 'hidden', backgroundColor: colors.surfaceRaised,
    alignItems: 'center', justifyContent: 'center', marginVertical: space.xs,
  },
});
