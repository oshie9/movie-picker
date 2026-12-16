import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { colors } from '@/constants/theme';

/** How far down the screen the glow reaches before fading into the background. */
export const BACKDROP_HEIGHT = 460;
/** Extra glow drawn above the top of the screen, so nothing dark shows during a fast pull. */
const OVERHANG = 240;
/** Blur fades to transparent near the image's edges; draw it larger so those edges stay off-screen. */
const BLEED = 90;
const TOTAL = BACKDROP_HEIGHT + OVERHANG;

type Props = { image: string | null; scrollY: SharedValue<number> };

/**
 * Soft, blurred glow behind the top of My Movies, taken from your latest film. It runs edge to
 * edge under the status bar and Dynamic Island. Pulling down zooms it, pinned to the top, so it
 * always fills the gap above the content; scrolling up moves it away at half speed.
 */
export function Backdrop({ image, scrollY }: Props) {
  const style = useAnimatedStyle(() => {
    const y = scrollY.get();
    // Scaling about the centre by (TOTAL - y) / TOTAL while shifting down by -y/2 keeps the top
    // edge fixed and moves the bottom edge with the content.
    const scale = y < 0 ? 1 - y / TOTAL : 1;
    return { transform: [{ translateY: -y / 2 }, { scale }] };
  });

  return (
    <Animated.View style={[styles.wrap, style]} pointerEvents="none">
      {image ? (
        <Image source={image} style={styles.image} contentFit="cover" blurRadius={30} transition={400} />
      ) : null}
      <LinearGradient
        colors={
          image
            ? ['rgba(11,11,13,0)', 'rgba(11,11,13,0.15)', 'rgba(11,11,13,0.6)', colors.background]
            : ['#2A2316', '#1E1A12', colors.background]
        }
        locations={image ? [0, 0.45, 0.75, 1] : [0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: -OVERHANG, left: 0, right: 0, height: TOTAL, overflow: 'hidden', backgroundColor: colors.background },
  image: { position: 'absolute', top: -BLEED, left: -BLEED, right: -BLEED, bottom: -BLEED, opacity: 0.85 },
});
