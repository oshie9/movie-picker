import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { colors } from '@/constants/theme';

export const BACKDROP_HEIGHT = 440;

type Props = { image: string | null; scrollY: SharedValue<number> };

/**
 * Soft, blurred glow behind the top of My Movies, taken from your latest film.
 * Pulling down stretches it to fill the gap (Apple TV style); scrolling up moves it
 * at half speed so it drifts away behind the grid.
 */
export function Backdrop({ image, scrollY }: Props) {
  const style = useAnimatedStyle(() => {
    const y = scrollY.get();
    const scale = y < 0 ? 1 - y / BACKDROP_HEIGHT : 1;
    return { transform: [{ translateY: -y / 2 }, { scale }] };
  });

  return (
    <Animated.View style={[styles.wrap, style]} pointerEvents="none">
      {image ? (
        <Image source={image} style={[StyleSheet.absoluteFill, styles.image]} contentFit="cover" blurRadius={40} transition={400} />
      ) : null}
      <LinearGradient
        colors={image ? ['rgba(11,11,13,0.25)', 'rgba(11,11,13,0.65)', colors.background] : ['#1E1A12', colors.background]}
        locations={image ? [0, 0.55, 1] : [0, 1]}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, height: BACKDROP_HEIGHT, overflow: 'hidden' },
  image: { opacity: 0.7 },
});
