import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation, Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';

import { colors } from './tokens';

/** A small copy of a TMDB image: plenty for a heavy blur, and quick to decode. */
const small = (url: string | null | undefined) => (typeof url === 'string' ? url.replace(/\/w\d+\//, '/w185/') : null);

/**
 * Cinema light: a film's artwork blurred far out, glowing through a dark room (Party's swipe page,
 * My Movies' top glow). Cross-fades when the image changes. Put it first in a page, absolutely filled.
 * `breathe`: the light swells and settles on a slow loop on the UI thread (Party's winner screen).
 * Still under Reduce Motion.
 */
export function AmbientGlow({ image, strength = 0.5, style, breathe = false }: { image: string | null | undefined; strength?: number; style?: StyleProp<ViewStyle>; breathe?: boolean }) {
  const src = small(image);
  const reduced = useReducedMotion();
  const breath = useSharedValue(0);
  useEffect(() => {
    if (!breathe || reduced) return;
    breath.set(withRepeat(withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(breath);
  }, [breathe, reduced, breath]);
  // Off (the default) leaves the glow exactly as it always was.
  const breathing = useAnimatedStyle(() => (breathe ? {
    opacity: 0.8 + 0.2 * breath.get(),
    transform: [{ scale: 1 + 0.06 * breath.get() }],
  } : { opacity: 1, transform: [{ scale: 1 }] }));
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {src ? (
        <Animated.View key={src} entering={FadeIn.duration(600)} exiting={FadeOut.duration(600)}
          style={[StyleSheet.absoluteFill, { opacity: strength, transform: [{ scale: 1.35 }] }]}>
          <Animated.View style={[StyleSheet.absoluteFill, breathing]}>
            <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={50} transition={0} />
          </Animated.View>
        </Animated.View>
      ) : null}
      <LinearGradient colors={['rgba(8,8,10,0.55)', 'rgba(8,8,10,0.25)', 'rgba(8,8,10,0.7)', colors.backgroundDeep]}
        locations={[0, 0.4, 0.78, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(255,214,150,0.10)', 'rgba(255,214,150,0)']} start={{ x: 0.85, y: 0 }} end={{ x: 0.35, y: 0.45 }}
        style={StyleSheet.absoluteFill} />
    </View>
  );
}
