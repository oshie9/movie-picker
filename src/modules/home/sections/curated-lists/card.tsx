import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { colors, GlassSurface, imageCache, PressableScale, Skeleton, space, TILE_PRESS_SCALE, type } from '@/design';

import { useCuratedRow, type CuratedPick } from './use-curated';

export const CARD_H = 168;
const POSTER_W = 76;
/** Three posters fanned on the right, like a stack of cards on a table. */
const FAN = [
  { rotate: '-9deg', right: 84, top: 30, z: 1 },
  { rotate: '7deg', right: 18, top: 34, z: 2 },
  { rotate: '-1deg', right: 50, top: 16, z: 3 },
] as const;

/**
 * A Curated List card, Apple Music style: the vibe's colour as a soft gradient, a fanned collage of
 * three of its posters, the name and "N films" in white, and a small glass chevron.
 */
export function CuratedCard({ pick, width }: { pick: CuratedPick; width: number }) {
  const router = useRouter();
  const row = useCuratedRow(pick.id);
  const art = row?.films.filter((f) => f.poster).slice(0, 3) ?? [];
  const tint = pick.vibe.tint;

  return (
    <PressableScale haptic="tap" scale={TILE_PRESS_SCALE} style={[styles.card, { width }]}
      onPress={() => router.push({ pathname: '/home/[row]', params: { row: pick.id } })}
      accessibilityRole="button" accessibilityLabel={`${pick.vibe.title}${row ? `, ${row.films.length} films` : ''}`}>
      <LinearGradient colors={[tint, `${tint}99`, '#0B0B0D']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill} />
      {art.length ? (
        <Animated.View entering={FadeIn.duration(360)} style={StyleSheet.absoluteFill}>
          {art.map((f, i) => (
            <View key={f.tmdbId} style={[styles.poster, { right: FAN[i].right, top: FAN[i].top, zIndex: FAN[i].z, transform: [{ rotate: FAN[i].rotate }] }]}>
              <Image source={f.poster} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy={imageCache} transition={240} />
            </View>
          ))}
        </Animated.View>
      ) : null}
      {/* Darkens the left so the words always read, and adds a soft sheen on top like glass. */}
      <LinearGradient colors={['rgba(8,8,10,0.72)', 'rgba(8,8,10,0.25)', 'rgba(8,8,10,0)']} locations={[0, 0.5, 0.8]}
        start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <LinearGradient colors={['rgba(255,255,255,0.10)', 'rgba(255,255,255,0)']} locations={[0, 0.4]}
        style={StyleSheet.absoluteFill} pointerEvents="none" />

      <View style={styles.words}>
        <Text style={styles.eyebrow}>CURATED</Text>
        <Text style={styles.title} numberOfLines={2}>{pick.vibe.title}</Text>
        {row ? <Text style={styles.count}>{row.films.length} films</Text> : <Skeleton width={56} height={13} radius={4} style={styles.countSkeleton} />}
      </View>
      <View style={styles.chevron}>
        <GlassSurface style={[StyleSheet.absoluteFill, styles.round]} intensity={30} />
        <SymbolView name="chevron.right" size={11} weight="bold" tintColor={colors.text} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    height: CARD_H, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  poster: {
    position: 'absolute', width: POSTER_W, aspectRatio: 2 / 3, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)',
  },
  words: { position: 'absolute', left: space.lg, bottom: space.lg, right: 150 },
  eyebrow: { ...type.eyebrow, color: 'rgba(255,255,255,0.7)', marginBottom: 4 },
  title: { ...type.title3, color: colors.text },
  count: { ...type.footnote, fontWeight: '500', color: 'rgba(255,255,255,0.75)', marginTop: 4 },
  countSkeleton: { marginTop: 6 },
  chevron: { position: 'absolute', right: 12, bottom: 12, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', zIndex: 5 },
  round: { borderRadius: 14 },
});
