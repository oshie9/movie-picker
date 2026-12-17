import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { colors, imageCache } from '@/design';

/** Round profile photo with a thin light ring. Without a photo: your initial on warm glass. */
export function Avatar({ photo, name, diameter }: { photo: string | null; name: string; diameter: number }) {
  const round = { width: diameter, height: diameter, borderRadius: diameter / 2 };
  return (
    <View style={[styles.ring, round]}>
      {photo ? (
        <Image cachePolicy={imageCache} source={photo} style={[StyleSheet.absoluteFill, { borderRadius: diameter / 2 }]} contentFit="cover" transition={200} />
      ) : (
        <LinearGradient colors={['#4A3A1E', colors.surfaceRaised]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, styles.center, { borderRadius: diameter / 2 }]}>
          <Text style={[styles.initial, { fontSize: diameter * 0.42 }]}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
        </LinearGradient>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)', overflow: 'hidden', backgroundColor: colors.surface },
  center: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontWeight: '700', color: colors.text },
});
