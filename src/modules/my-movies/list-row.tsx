import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, ImdbBadge, PressableScale, radius, type } from '@/design';
import { starString } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { sized } from './poster-card';

export const LIST_ROW_HEIGHT = 96;
const THUMB_W = 56;

type Props = { entry: LogEntry; averageRating: string | null | undefined };

/** The list size of the grid: small poster, title, year and genres, your stars and IMDb. */
export const FilmListRow = memo(function FilmListRow({ entry, averageRating }: Props) {
  const stars = starString(entry.rating);
  return (
    <PressableScale
      scale={0.98}
      onPress={() => router.push({ pathname: '/film/[id]', params: { id: entry.imdbID } })}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={`${entry.title}, ${entry.year}`}
    >
      <View style={styles.thumb}>
        {entry.poster ? (
          <Image source={sized(entry.poster, THUMB_W)} style={StyleSheet.absoluteFill} contentFit="cover"
            cachePolicy="memory-disk" recyclingKey={entry.imdbID} transition={150} />
        ) : null}
      </View>
      <View style={styles.text}>
        <Text style={type.headline} numberOfLines={1}>{entry.title}</Text>
        <Text style={type.footnote} numberOfLines={1}>
          {[entry.year, ...entry.genres.slice(0, 2)].filter(Boolean).join(' · ')}
        </Text>
        <View style={styles.meta}>
          {stars ? <Text style={styles.stars}>{stars}</Text> : null}
          {averageRating ? (
            <View style={styles.imdb}>
              <ImdbBadge height={13} />
              <Text style={type.caption}>{averageRating}</Text>
            </View>
          ) : null}
          {entry.favorite ? <Text style={styles.heart}>♥</Text> : null}
        </View>
      </View>
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  row: { height: LIST_ROW_HEIGHT - 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumb: { width: THUMB_W, height: THUMB_W * 1.5, borderRadius: radius.sm, backgroundColor: colors.surface, overflow: 'hidden' },
  text: { flex: 1, gap: 3 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 16 },
  stars: { ...type.caption, color: colors.accent, letterSpacing: 1 },
  imdb: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heart: { ...type.caption, color: colors.love },
});
