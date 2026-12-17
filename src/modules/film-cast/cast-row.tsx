import { Image } from 'expo-image';
import { router } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { colors, FadeInContent, PressableScale, Skeleton, SectionHeader, space, TILE_PRESS_SCALE, type, imageCache } from '@/design';
import { useFilmExtras, useFilmPageSettings, type Person } from '@/modules/film-core';

const FACE = 76;

/** Apple TV-style "Cast & Crew": a swipeable row of round faces. Tap one to see their films. */
export function CastRow({ imdbID }: { imdbID: string }) {
  const { castCrew } = useFilmPageSettings();
  const extras = useFilmExtras(imdbID);
  const people = extras?.people;
  if (!castCrew) return null;
  if (extras === undefined) {
    return (
      <View style={styles.wrap} accessibilityElementsHidden>
        <SectionHeader title="Cast & Crew" />
        <View style={[styles.list, styles.skeletonRow]}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={styles.face}>
              <Skeleton width={FACE} height={FACE} radius={FACE / 2} />
              <Skeleton width={58} height={11} radius={4} style={{ marginTop: 10 }} />
            </View>
          ))}
        </View>
      </View>
    );
  }
  if (!people?.length) return null;
  return (
    <FadeInContent style={styles.wrap}>
      <SectionHeader title="Cast & Crew" />
      <FlatList horizontal data={people} keyExtractor={(p) => `${p.id}`} renderItem={({ item }) => <Face person={item} />}
        showsHorizontalScrollIndicator={false} contentContainerStyle={styles.list}
        initialNumToRender={6} windowSize={5} removeClippedSubviews />
    </FadeInContent>
  );
}

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

function Face({ person }: { person: Person }) {
  return (
    <PressableScale haptic="tap" scale={TILE_PRESS_SCALE} style={styles.face} accessibilityRole="button"
      accessibilityLabel={`${person.name}, ${person.role}`}
      onPress={() => router.push({ pathname: '/person/[id]', params: { id: String(person.id), name: person.name } })}>
      <View style={styles.circle}>
        {person.photo ? (
          <Image cachePolicy={imageCache} source={person.photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={person.photo} />
        ) : (
          <Text style={styles.initials}>{initials(person.name)}</Text>
        )}
      </View>
      <Text style={styles.name} numberOfLines={2}>{person.name}</Text>
      <Text style={styles.role} numberOfLines={1}>{person.role}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xl },
  list: { paddingHorizontal: space.xl, gap: 14 },
  skeletonRow: { flexDirection: 'row', overflow: 'hidden' },
  face: { width: FACE + 8, alignItems: 'center' },
  circle: { width: FACE, height: FACE, borderRadius: FACE / 2, overflow: 'hidden', backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  initials: { ...type.title3, color: colors.textSecondary },
  name: { ...type.footnote, fontWeight: '600', color: colors.text, textAlign: 'center', marginTop: 8 },
  role: { ...type.caption, fontWeight: '400', textAlign: 'center', marginTop: 1 },
});
