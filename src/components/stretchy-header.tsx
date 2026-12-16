import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { colors } from '@/constants/theme';

type Props = {
  /** The screen's vertical scroll position, driven by `useStretchyScroll`. */
  scrollY: Animated.Value;
  height: number;
  /** Backdrop image. Without one, a warm amber glow fills the header. */
  image?: string | null;
  /** Content laid over the bottom of the header, such as the page title. */
  children?: ReactNode;
};

/** Scroll tracking for a screen with a StretchyHeader. Spread `scrollProps` onto an Animated.ScrollView or FlatList. */
export function useStretchyScroll() {
  const [scrollY] = useState(() => new Animated.Value(0));
  const [onScroll] = useState(() =>
    Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }),
  );
  return {
    scrollY,
    scrollProps: {
      onScroll,
      scrollEventThrottle: 16,
      contentInsetAdjustmentBehavior: 'never' as const,
      alwaysBounceVertical: true,
    },
  };
}

/**
 * Apple TV-style header. Pull down past the top and the artwork grows to fill the gap instead of
 * leaving a hard edge and black space; scroll up and it drifts away at half speed.
 * Place it as the first child of an Animated.ScrollView / FlatList that uses `useStretchyScroll`.
 */
export function StretchyHeader({ scrollY, height, image, children }: Props) {
  const translateY = scrollY.interpolate({
    inputRange: [-height, 0, height],
    outputRange: [-height / 2, 0, height / 2],
    extrapolateLeft: 'extend',
    extrapolateRight: 'clamp',
  });
  const scale = scrollY.interpolate({
    inputRange: [-height, 0],
    outputRange: [2, 1],
    extrapolateLeft: 'extend',
    extrapolateRight: 'clamp',
  });
  const contentOpacity = scrollY.interpolate({
    inputRange: [0, height * 0.6],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={{ height }}>
      <Animated.View style={[styles.art, { height, transform: [{ translateY }, { scale }] }]}>
        {image ? (
          <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        ) : (
          <LinearGradient
            colors={['#3A2A0E', '#1E1709', colors.background]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.6, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}
        <LinearGradient
          colors={['rgba(11,11,13,0.25)', 'rgba(11,11,13,0)', 'rgba(11,11,13,0.75)', colors.background]}
          locations={[0, 0.3, 0.75, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View style={[styles.content, { opacity: contentOpacity }]}>{children}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', backgroundColor: colors.surface },
  content: { flex: 1, justifyContent: 'flex-end' },
});
