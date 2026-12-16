import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import type { DeckFilm } from '../swipe-deck';

/** A small copy of a TMDB image: plenty for a heavy blur, and quick to decode. */
const small = (url: string | null | undefined) => (typeof url === 'string' ? url.replace(/\/w\d+\//, '/w185/') : url ?? null);

/**
 * Cinema light behind the swipe stack: the current film's artwork, blurred far out, glowing through
 * a charcoal room. It cross-fades as each new film comes up. Remove this file and its one line in
 * local-party-screen.tsx to go back to plain black.
 */
export function Ambient({ film }: { film: DeckFilm | undefined }) {
  const src = small(film?.poster ?? film?.backdrop);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {src && film ? (
        <Animated.View key={film.key} entering={FadeIn.duration(600)} exiting={FadeOut.duration(600)} style={styles.art}>
          <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={50} transition={0} />
        </Animated.View>
      ) : null}
      {/* Keep the room dark: light pools in the middle and falls off to near black at the edges. */}
      <LinearGradient colors={['rgba(8,8,10,0.55)', 'rgba(8,8,10,0.25)', 'rgba(8,8,10,0.7)', '#08080A']}
        locations={[0, 0.4, 0.78, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(255,214,150,0.10)', 'rgba(255,214,150,0)']} start={{ x: 0.85, y: 0 }} end={{ x: 0.35, y: 0.45 }}
        style={StyleSheet.absoluteFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  art: { ...StyleSheet.absoluteFill, opacity: 0.55, transform: [{ scale: 1.35 }] },
});
