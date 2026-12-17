import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Image as RNImage, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedRef, useAnimatedStyle, useScrollOffset, type SharedValue } from 'react-native-reanimated';

import { colors, imageCache, PressableScale, SectionHeader, space, TILE_PRESS_SCALE } from '@/design';

import { ALL_DECADES, type Door } from '../../catalog';
import { shade, useCoverFilm } from '../art-tint';

const W = 138;
const H = Math.round(W * 1.5);
const STEP = W + space.md;
/** How much wider than the tile the still is, so it can drift as you scroll. */
const DRIFT = 0.3;
const grain = require('../../../../../assets/images/grain.png');

/** One colour per decade, from sepia silents to neon eighties to cool streaming-era cyan. */
const TINT: Record<number, string> = {
  1920: '#9A7B4F', 1930: '#80808A', 1940: '#566778', 1950: '#C2655B', 1960: '#D08A2E', 1970: '#A0522D',
  1980: '#C2367A', 1990: '#3C8D7A', 2000: '#4A6FA5', 2010: '#6A4C93', 2020: '#2E8B9A',
};

/**
 * Explore by Decade: poster-sized tiles from the 1920s to the 2020s. The year is the art: huge SF Pro
 * numerals over the decade's colour, film grain, and a faded still from its best-known film that
 * drifts as you scroll. Tap for "Best of the 1970s".
 */
export function DecadesSection() {
  const ref = useAnimatedRef<Animated.ScrollView>();
  const scrollX = useScrollOffset(ref);
  return (
    <View style={styles.wrap}>
      <SectionHeader title="Explore by Decade" subtitle="A century of cinema, ten years at a time." />
      <Animated.ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
        contentContainerStyle={styles.row} decelerationRate="fast" snapToInterval={STEP}>
        {ALL_DECADES.map((d, i) => <DecadeTile key={d.id} door={d} index={i} scrollX={scrollX} />)}
      </Animated.ScrollView>
    </View>
  );
}

const hasBackdrop = (f: { backdrop: string | null }) => !!f.backdrop;

function DecadeTile({ door, index, scrollX }: { door: Door; index: number; scrollX: SharedValue<number> }) {
  const router = useRouter();
  const from = Number(door.id.slice(7));
  const tint = TINT[from] ?? '#555555';
  const still = useCoverFilm(door.params, hasBackdrop);
  const century = String(from).slice(0, 2);
  const years = `${String(from).slice(2)}s`;

  const drift = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(scrollX.value - index * STEP, [-STEP * 3, STEP * 3], [-W * DRIFT / 2, W * DRIFT / 2], 'clamp') }],
  }));

  return (
    <PressableScale haptic="tap" scale={TILE_PRESS_SCALE} style={styles.tile}
      onPress={() => router.push({ pathname: '/home/[row]', params: { row: `door:${door.id}` } })}
      accessibilityRole="button" accessibilityLabel={`Best of the ${door.title}`}>
      <LinearGradient colors={[tint, shade(tint, 0.55), shade(tint, 0.85)]} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />
      {still?.backdrop ? (
        <Animated.View style={[styles.still, drift]}>
          <Image source={still.backdrop} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy={imageCache} transition={300} />
        </Animated.View>
      ) : null}
      {/* The decade's colour washed over the still, then grain, like a print. */}
      <LinearGradient colors={[`${tint}88`, `${shade(tint, 0.6)}CC`, shade(tint, 0.88)]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      <RNImage source={grain} resizeMode="repeat" style={[StyleSheet.absoluteFill, styles.grain]} />
      <LinearGradient colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']} locations={[0, 0.35]} style={StyleSheet.absoluteFill} />

      <View style={styles.words}>
        <Text style={styles.century} allowFontScaling={false}>{century}</Text>
        <Text style={styles.years} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit>{years}</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xxl },
  row: { gap: space.md, paddingHorizontal: space.xl },
  tile: {
    width: W, height: H, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  still: { position: 'absolute', top: 0, bottom: 0, left: -W * DRIFT / 2, width: W * (1 + DRIFT), opacity: 0.55 },
  grain: { opacity: 0.09 },
  words: { position: 'absolute', left: 12, right: 10, bottom: 8 },
  century: { fontSize: 26, lineHeight: 28, fontWeight: '300', letterSpacing: -0.5, color: 'rgba(255,255,255,0.72)' },
  years: { fontSize: 66, lineHeight: 70, fontWeight: '800', letterSpacing: -3, color: colors.text },
});
