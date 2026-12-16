import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius } from '@/constants/theme';

type Props = {
  imdbID: string;
  title: string;
  poster: string | null;
  caption?: string;
  captionColor?: string;
  width?: number;
};

export function PosterTile({ imdbID, title, poster, caption, captionColor, width }: Props) {
  return (
    <Link href={{ pathname: '/film/[id]', params: { id: imdbID } }} asChild>
      <Pressable style={width ? { width } : undefined} accessibilityLabel={title}>
        <View style={styles.poster}>
          {poster ? (
            <Image source={poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          ) : (
            <Text style={styles.fallback} numberOfLines={3}>{title}</Text>
          )}
        </View>
        {caption ? (
          <Text style={[styles.caption, captionColor ? { color: captionColor } : null]} numberOfLines={1}>
            {caption}
          </Text>
        ) : null}
      </Pressable>
    </Link>
  );
}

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
  caption: { marginTop: 6, fontSize: 12, fontWeight: '600', color: colors.accent },
});
