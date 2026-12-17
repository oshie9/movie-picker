import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, PressableScale, radius, TILE_PRESS_SCALE, type } from '@/design';
import { starString } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { hasVisibleInfo, type MyMoviesSettings } from './settings';

type Props = {
  entry: LogEntry;
  averageRating: string | null | undefined;
  settings: MyMoviesSettings;
  width: number;
};

const FADE = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.88)'] as const;
const FADE_STOPS = [0, 0.45, 1] as const;

/** TMDB serves several sizes; ask for one close to what's drawn so scrolling decodes less. */
export function sized(url: string | null, width: number) {
  if (!url) return url;
  const w = width <= 70 ? 'w185' : width <= 140 ? 'w342' : 'w500';
  return url.replace(/\/w\d+\//, `/${w}/`);
}

export const PosterCard = memo(function PosterCard({ entry, averageRating, settings, width }: Props) {
  // Text gets cramped on the smallest grid, so that size is always poster-only.
  const info = hasVisibleInfo(settings) && width >= 100;
  const year = settings.showYear && entry.year ? entry.year : null;
  const avg = settings.showAverageRating && averageRating ? averageRating : null;
  const yours = settings.showYourRating ? starString(entry.rating) : '';
  const shadow = settings.showFade ? null : styles.shadow;

  return (
    // No <Link asChild> here: it flattens the child's style in a way that dropped the size and left
    // every poster 0pt tall (empty page). Navigating in onPress keeps the style untouched.
    <PressableScale
      scale={TILE_PRESS_SCALE}
      onPress={() => router.push({ pathname: '/film/[id]', params: { id: entry.imdbID } })}
      style={[styles.card, { width, height: Math.round(width * 1.5) }]}
      accessibilityRole="button"
      accessibilityLabel={label(entry, averageRating)}
    >
      {entry.poster ? (
        <Image
          source={sized(entry.poster, width)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="top"
          transition={150}
          cachePolicy="memory-disk"
          recyclingKey={entry.imdbID}
        />
      ) : (
        <Text style={styles.fallback} numberOfLines={4}>{entry.title}</Text>
      )}

      {info && entry.poster ? (
        <>
          {settings.showFade ? (
            <LinearGradient colors={FADE} locations={FADE_STOPS} style={styles.fade} pointerEvents="none" />
          ) : null}
          <View style={styles.text} pointerEvents="none">
            {settings.showTitle ? (
              <Text style={[styles.title, shadow]} numberOfLines={2}>{entry.title}</Text>
            ) : null}
            {year || avg ? (
              <Text style={[styles.meta, shadow]} numberOfLines={1}>
                {year}
                {year && avg ? '  ' : ''}
                {avg ? `★ ${avg}` : ''}
              </Text>
            ) : null}
            {yours ? <Text style={[styles.yours, shadow]} numberOfLines={1}>{yours}</Text> : null}
          </View>
        </>
      ) : null}
    </PressableScale>
  );
});

function label(e: LogEntry, avg: string | null | undefined) {
  const parts = [e.title, e.year];
  if (avg) parts.push(`IMDb ${avg}`);
  if (e.rating) parts.push(`your rating ${e.rating} of 5`);
  if (e.status === 'watchlist') parts.push('on watchlist');
  return parts.filter(Boolean).join(', ');
}

const styles = StyleSheet.create({
  card: {
    flexShrink: 0,
    borderRadius: radius.poster,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  fallback: { ...type.headline, padding: 10 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  text: { paddingHorizontal: 9, paddingBottom: 9, gap: 2 },
  title: { ...type.footnote, fontWeight: '600', color: colors.text },
  meta: { ...type.caption, fontWeight: '500', color: colors.metaOnArt, fontVariant: ['tabular-nums'] },
  yours: { ...type.caption, color: colors.accent, letterSpacing: 1 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
});
