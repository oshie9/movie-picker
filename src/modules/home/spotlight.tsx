import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colors, FadeInContent, imageCache, space, type } from '@/design';

import { FeedShelf } from './shelf';
import type { FeedRow, Spotlight } from './use-home-feed';

/**
 * This week's Spotlight: a director or actor behind films you loved, with their photo, why they're
 * here, and their films you haven't logged. Changes every week.
 */
export function SpotlightSection({ spotlight, onParty }: { spotlight: Spotlight; onParty?: (row: FeedRow) => void }) {
  const { person, role, lovedTitles, films } = spotlight;
  const why = lovedTitles.length
    ? `${role === 'director' ? 'Director' : 'Star'} of ${lovedTitles.join(' and ')}, which you loved`
    : role === 'director' ? 'A director you love' : 'An actor you love';
  const row: FeedRow = { id: 'spotlight', title: `${person.name}`, eyebrow: 'SPOTLIGHT', films, caption: 'year' };
  return (
    <FadeInContent style={styles.wrap}>
      <View style={styles.header}>
        {person.photo ? (
          <Image source={person.photo} style={styles.photo} contentFit="cover" cachePolicy={imageCache} transition={200} />
        ) : (
          <View style={[styles.photo, styles.initial]}><Text style={type.title2}>{person.name.slice(0, 1)}</Text></View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>SPOTLIGHT · THIS WEEK</Text>
          <Text style={type.title2} numberOfLines={1}>{person.name}</Text>
          <Text style={type.footnote} numberOfLines={2}>{why}</Text>
        </View>
      </View>
      <FeedShelf row={row} header={false} onParty={onParty} />
    </FadeInContent>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xxl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, marginBottom: space.md },
  photo: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.surface },
  initial: { alignItems: 'center', justifyContent: 'center' },
  eyebrow: { ...type.eyebrow, color: colors.accent, marginBottom: 2 },
});
