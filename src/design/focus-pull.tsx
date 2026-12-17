import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { imageCache } from './cache';
import { colors } from './tokens';

type Props = {
  source: string | null | undefined;
  /** 0 = fully out of focus, 1 = sharp. Drive it with a spring or timing (UI thread). */
  focus: SharedValue<number>;
  /** 0..1 flash of soft warm light over the image (the moment focus locks). Optional. */
  bloom?: SharedValue<number>;
  style?: StyleProp<ViewStyle>;
};

/**
 * A camera focus pull: the image starts soft and comes sharp as `focus` goes 0 → 1, with an
 * optional bloom of light as it locks. A sharp copy sits under a blurred copy that fades away, so
 * it runs entirely on the UI thread at full refresh rate. Fills its parent; clip it there.
 * First used by Party's winner screen ("The Spotlight").
 */
export function FocusPull({ source, focus, bloom, style }: Props) {
  const soft = useAnimatedStyle(() => ({ opacity: interpolate(focus.get(), [0, 0.85, 1], [1, 0.25, 0], 'clamp') }));
  const light = useAnimatedStyle(() => ({ opacity: bloom ? bloom.get() * 0.5 : 0 }));
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {source ? (
        <>
          <Image cachePolicy={imageCache} source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />
          <Animated.View style={[StyleSheet.absoluteFill, soft]}>
            <Image cachePolicy={imageCache} source={source} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={22} transition={0} />
          </Animated.View>
        </>
      ) : null}
      {bloom ? <Animated.View style={[StyleSheet.absoluteFill, styles.bloom, light]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloom: { backgroundColor: colors.warmLight },
});
