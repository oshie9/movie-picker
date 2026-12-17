import { useEffect } from 'react';
import { ScrollView, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { colors, radius, space } from './tokens';

/**
 * Skeleton placeholders: soft grey shapes that breathe while content loads, instead of spinners.
 * When the real content arrives, wrap it in `<FadeInContent>` so it fades in where the shapes were.
 */
export function Skeleton({ width, height, radius: r = radius.sm, style }: {
  width?: DimensionValue; height?: DimensionValue; radius?: number; style?: StyleProp<ViewStyle>;
}) {
  const pulse = useSharedValue(0.55);
  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(pulse);
  }, [pulse]);
  const animated = useAnimatedStyle(() => ({ opacity: pulse.get() }));
  return <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: colors.surface }, animated, style]} />;
}

/** Lines of text: the last one is shorter, like a paragraph. */
export function SkeletonText({ lines = 2, lineHeight = 14, style }: { lines?: number; lineHeight?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 8 }, style]}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={lineHeight} width={i === lines - 1 && lines > 1 ? '60%' : '100%'} radius={4} />
      ))}
    </View>
  );
}

/** A 2:3 poster shape. */
export const SkeletonPoster = ({ width }: { width: number }) => <Skeleton width={width} height={width * 1.5} radius={radius.md} />;

/** A row heading and a strip of posters, matching Discover's shelves. */
export function SkeletonShelf({ posterWidth = 124, count = 4 }: { posterWidth?: number; count?: number }) {
  return (
    <View style={styles.shelf}>
      <Skeleton width={160} height={20} radius={6} style={styles.title} />
      <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {Array.from({ length: count }, (_, i) => <SkeletonPoster key={i} width={posterWidth} />)}
      </ScrollView>
    </View>
  );
}

/** Fades real content in where the skeleton was. */
export const contentFadeIn = FadeIn.duration(260);
export function FadeInContent({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Animated.View entering={contentFadeIn} style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  shelf: { marginTop: space.xxl },
  title: { marginHorizontal: space.xl, marginBottom: space.md },
  row: { gap: space.md, paddingHorizontal: space.xl },
});
