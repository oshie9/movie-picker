import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { memo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius } from '@/constants/theme';
import { imageCache, PressableScale, TILE_PRESS_SCALE, type, WatchedMark } from '@/design';

import { imdbIdFor } from './tmdb';

type Props = {
  title: string;
  poster: string | null;
  width: number;
  year?: string;
  caption?: string;
  captionColor?: string;
  /** Logged films already know their IMDb id. */
  imdbID?: string;
  /** Recommended films only have a TMDB id; we look up the IMDb id on tap. */
  tmdbId?: number;
  /** Hold to open the poster menu. */
  onLongPress?: () => void;
};

/** A 2:3 poster that opens the film page. Memoised so long rows don't re-render every poster. */
export const Poster = memo(function Poster({ title, poster, width, year, caption, captionColor, imdbID, tmdbId, onLongPress }: Props) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);

  const open = async () => {
    if (opening) return;
    let id = imdbID ?? null;
    if (!id && tmdbId != null) {
      setOpening(true);
      id = await imdbIdFor(tmdbId);
      setOpening(false);
    }
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
  };

  return (
    <PressableScale onPress={open} onLongPress={onLongPress} delayLongPress={350} scale={TILE_PRESS_SCALE} style={{ width }} accessibilityRole="button" accessibilityLabel={title}>
      <View style={styles.poster}>
        {poster ? (
          <Image source={poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy={imageCache} recyclingKey={poster} />
        ) : (
          <Text style={styles.fallback} numberOfLines={3}>{title}</Text>
        )}
        <WatchedMark imdbID={imdbID} title={title} year={year} />
        {opening ? (
          <View style={styles.busy}><ActivityIndicator color={colors.text} /></View>
        ) : null}
      </View>
      {caption ? (
        <Text style={[styles.caption, captionColor ? { color: captionColor } : null]} numberOfLines={1}>{caption}</Text>
      ) : null}
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  poster: {
    aspectRatio: 2 / 3,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 10,
  },
  fallback: { fontFamily: fonts.serif, fontSize: 18, color: colors.text },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  caption: { ...type.caption, marginTop: 6 },
});
