import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { colors } from './tokens';

/** A small copy of a TMDB image: plenty for a heavy blur, and quick to decode. */
const small = (url: string | null | undefined) => (typeof url === 'string' ? url.replace(/\/w\d+\//, '/w185/') : null);

/**
 * Cinema light: a film's artwork blurred far out, glowing through a dark room (Party's swipe page,
 * My Movies' top glow). Cross-fades when the image changes. Put it first in a page, absolutely filled.
 */
export function AmbientGlow({ image, strength = 0.5, style }: { image: string | null | undefined; strength?: number; style?: StyleProp<ViewStyle> }) {
  const src = small(image);
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {src ? (
        <Animated.View key={src} entering={FadeIn.duration(600)} exiting={FadeOut.duration(600)}
          style={[StyleSheet.absoluteFill, { opacity: strength, transform: [{ scale: 1.35 }] }]}>
          <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={50} transition={0} />
        </Animated.View>
      ) : null}
      <LinearGradient colors={['rgba(8,8,10,0.55)', 'rgba(8,8,10,0.25)', 'rgba(8,8,10,0.7)', colors.backgroundDeep]}
        locations={[0, 0.4, 0.78, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(255,214,150,0.10)', 'rgba(255,214,150,0)']} start={{ x: 0.85, y: 0 }} end={{ x: 0.35, y: 0.45 }}
        style={StyleSheet.absoluteFill} />
    </View>
  );
}
