import RNMaskedView from '@react-native-masked-view/masked-view';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ComponentType, type ReactElement } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';

import { imageCache, spring } from '@/design';

import type { Tier } from './data';

// Same cast as Party's swipe deck: the package's class typings don't fit React 19's JSX types.
const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;
const ASPECT = 600 / 456;

/**
 * A trophy from the art set. Locked: a dark silhouette. `unlock` plays the reveal (scale-in spring,
 * a slow turn and a light sweep across the metal), all on the UI thread.
 */
export function Trophy({ tier, width, locked, unlock, animate = true }: {
  tier: Tier; width: number; locked?: boolean; unlock?: boolean; animate?: boolean;
}) {
  const height = width * ASPECT;
  const scale = useSharedValue(unlock && animate ? 0.6 : 1);
  const turn = useSharedValue(0);
  const sweep = useSharedValue(-1);

  useEffect(() => {
    if (!unlock || !animate || locked) return;
    scale.set(withSpring(1, { ...spring.gentle, damping: 12 }));
    turn.set(withSequence(withTiming(0.35, { duration: 1400, easing: Easing.out(Easing.cubic) }),
      withRepeat(withSequence(withTiming(-0.35, { duration: 2600, easing: Easing.inOut(Easing.sin) }), withTiming(0.35, { duration: 2600, easing: Easing.inOut(Easing.sin) })), -1, true)));
    sweep.set(withRepeat(withDelay(300, withSequence(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), withDelay(2400, withTiming(-1, { duration: 0 })))), -1));
  }, [unlock, animate, locked, scale, turn, sweep]);

  const body = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { scale: scale.get() }, { rotateY: `${turn.get() * 18}deg` }],
  }));
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: sweep.get() * width * 1.2 }, { rotate: '20deg' }] }));

  const art = (
    <Image cachePolicy={imageCache} source={tier.art} style={{ width, height }} contentFit="contain"
      tintColor={locked ? '#1E1E22' : undefined} />
  );

  return (
    <Animated.View style={[{ width, height }, body]}>
      {locked || !unlock || !animate ? art : (
        <MaskedView style={{ width, height }} maskElement={<Image cachePolicy={imageCache} source={tier.art} style={{ width, height }} contentFit="contain" />}>
          {art}
          <Animated.View style={[styles.band, { height: height * 1.4, top: -height * 0.2, width: width * 0.35, left: width * 0.32 }, band]} pointerEvents="none">
            <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </MaskedView>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute' },
});
