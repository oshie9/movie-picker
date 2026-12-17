import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, imageCache, ListGroup, ListRow, radius, size, space, type } from '@/design';

import { useProfile } from './store';

/** The Top 5 as a list: tap a place to choose its film. */
export function FavouritesScreen() {
  const router = useRouter();
  const { top5 } = useProfile();
  return (
    <>
      <Stack.Screen options={{ title: 'Favorites' }} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <ListGroup footer="Your number 1 sits in the middle of your profile. Tip: hold a poster on your profile to change it.">
          {top5.map((film, slot) => (
            <ListRow key={slot}
              title={film?.title ?? 'Choose a film'}
              subtitle={slot === 0 ? 'Number 1' : `Number ${slot + 1}`}
              onPress={() => router.push({ pathname: '/profile/pick', params: { mode: 'favourite', slot: String(slot) } })}
              leading={
                <View style={styles.thumb}>
                  {film?.poster ? <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" />
                    : <Text style={[type.headline, { color: slot === 0 ? colors.text : colors.textSecondary }]}>{slot + 1}</Text>}
                </View>
              } />
          ))}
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
