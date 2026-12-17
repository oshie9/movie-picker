import RNMaskedView from '@react-native-masked-view/masked-view';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentType, ReactElement } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';

import { imageCache } from '@/design';

const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

/**
 * The Discover hero art (PR 85): a heavily blurred copy fills every edge and the sharp art melts into
 * it toward the top, sides and bottom. Fills its parent.
 */
export function EdgeBlurArt({ uri, artKey, vertical = [0.02, 0.22, 0.62, 0.92] }: {
  uri: string; artKey: string; vertical?: [number, number, number, number];
}) {
  return (
    <>
      <Image key={`b-${artKey}`} cachePolicy={imageCache} source={uri} style={StyleSheet.absoluteFill}
        contentFit="cover" blurRadius={36} transition={500} />
      <MaskedView style={StyleSheet.absoluteFill} maskElement={
        <LinearGradient colors={['transparent', '#000', '#000', 'transparent']} locations={vertical}
          style={StyleSheet.absoluteFill} />
      }>
        <MaskedView style={StyleSheet.absoluteFill} maskElement={
          <LinearGradient colors={['transparent', '#000', '#000', 'transparent']} locations={[0, 0.16, 0.84, 1]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        }>
          <Image key={`s-${artKey}`} cachePolicy={imageCache} source={uri} style={StyleSheet.absoluteFill}
            contentFit="cover" transition={500} />
        </MaskedView>
      </MaskedView>
    </>
  );
}
