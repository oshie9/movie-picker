import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { colors, fonts, radius } from '@/constants/theme';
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

export const PosterCard = memo(function PosterCard({ entry, averageRating, settings, width }: Props) {
  const info = hasVisibleInfo(settings);
  const year = settings.showYear && entry.year ? entry.year : null;
  const avg = settings.showAverageRating && averageRating ? averageRating : null;
  const yours = settings.showYourRating ? starString(entry.rating) : '';
  const shadow = settings.showFade ? null : styles.shadow;
  // Same press feel as Party: a quick spring down to 96% and a soft tick.
  const press = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 - press.get() * 0.04 }] }));

  return (
    <Animated.View style={[styles.cell, { width, height: Math.round(width * 1.5) }, pressStyle]}>
      <Link href={{ pathname: '/film/[id]', params: { id: entry.imdbID } }} asChild>
        <Pressable
          style={styles.card}
          accessibilityLabel={label(entry, averageRating)}
          onPressIn={() => {
            press.set(withSpring(1, { damping: 20, stiffness: 400 }));
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
          }}
          onPressOut={() => press.set(withSpring(0, { damping: 18, stiffness: 300 }))}
        >
          {entry.poster ? (
            <Image source={entry.poster} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={200} recyclingKey={entry.imdbID} />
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
        </Pressable>
      </Link>
    </Animated.View>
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
  cell: { flexShrink: 0, flexGrow: 0 },
  card: {
    flex: 1,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  fallback: { fontFamily: fonts.serif, fontSize: 17, color: colors.text, padding: 10 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  text: { paddingHorizontal: 9, paddingBottom: 9, gap: 2 },
  title: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', letterSpacing: -0.1 },
  meta: { color: 'rgba(255,255,255,0.78)', fontSize: 11.5, fontWeight: '500', fontVariant: ['tabular-nums'] },
  yours: { color: colors.accent, fontSize: 11, letterSpacing: 1 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
});
