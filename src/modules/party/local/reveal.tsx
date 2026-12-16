import RNMaskedView from '@react-native-masked-view/masked-view';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState, type ComponentType, type ReactElement } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/constants/theme';

import type { DeckFilm } from '../swipe-deck';
import { imdbIdFor } from './deck';

// The package's class typings predate React 19's; it is a normal component at runtime.
const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;

/** The film's title treatment (its logo) from TMDB, English or language-free, if it has one. */
async function fetchLogo(film: DeckFilm): Promise<string | null> {
  if (!TMDB_KEY) return null;
  try {
    let id = film.tmdbId ?? null;
    if (!id && film.imdbID) {
      const res = await fetch(`https://api.themoviedb.org/3/find/${film.imdbID}?external_source=imdb_id&api_key=${TMDB_KEY}`);
      const data = (await res.json()) as { movie_results?: { id: number }[] };
      id = data.movie_results?.[0]?.id ?? null;
    }
    if (!id) return null;
    const res = await fetch(`https://api.themoviedb.org/3/movie/${id}/images?include_image_language=en,null&api_key=${TMDB_KEY}`);
    const data = (await res.json()) as { logos?: { file_path: string; iso_639_1: string | null }[] };
    const logo = data.logos?.find((l) => l.iso_639_1 === 'en') ?? data.logos?.[0];
    if (!logo) return null;
    const url = `https://image.tmdb.org/t/p/w500${logo.file_path}`;
    await Image.prefetch(url);
    return url;
  } catch {
    return null;
  }
}

// When each beat lands, in ms from the moment the screen goes dark.
const T_POSTER = 450;
const T_BLOOM = 1900;
const T_LOGO = 2900;
const T_GLOW = 3400;
const T_UI = 3900;

/**
 * Tonight's film, revealed like a premiere:
 * dark, then the poster springs up with a thud, blooms into the full backdrop (which keeps drifting
 * slowly, Ken Burns style), the title logo fades in, a soft glow in the film's own colours breathes
 * around the edges, and finally "Enjoy the show." Self-contained; nothing else imports it.
 */
export function Reveal({ film }: { film: DeckFilm }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [poster] = useState(() => new Animated.Value(0));
  const [bloom] = useState(() => new Animated.Value(0));
  const [drift] = useState(() => new Animated.Value(0));
  const [logoIn] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [ui] = useState(() => new Animated.Value(0));
  const [logo, setLogo] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchLogo(film).then((url) => { if (alive) setLogo(url); });
    const art = film.backdrop ?? film.poster;
    if (art) Image.prefetch(art);
    return () => { alive = false; };
  }, [film]);

  useEffect(() => {
    const at = (ms: number, fn: () => void) => setTimeout(fn, ms);
    const timers = [
      at(T_POSTER, () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        Animated.spring(poster, { toValue: 1, useNativeDriver: true, damping: 11, stiffness: 120, mass: 1 }).start();
      }),
      at(T_BLOOM, () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Animated.timing(bloom, { toValue: 1, duration: 1100, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: true }).start();
        Animated.loop(Animated.sequence([
          Animated.timing(drift, { toValue: 1, duration: 16000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(drift, { toValue: 0, duration: 16000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])).start();
      }),
      at(T_LOGO, () => {
        Animated.timing(logoIn, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      }),
      at(T_GLOW, () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
        Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: true }).start(() => {
          Animated.loop(Animated.sequence([
            Animated.timing(glow, { toValue: 0.45, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(glow, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ])).start();
        });
      }),
      at(T_UI, () => {
        Animated.timing(ui, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      }),
    ];
    return () => {
      timers.forEach(clearTimeout);
      [poster, bloom, drift, logoIn, glow, ui].forEach((v) => v.stopAnimation());
    };
  }, [poster, bloom, drift, logoIn, glow, ui]);

  const open = async () => {
    const id = await imdbIdFor(film);
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
    else Alert.alert('Details Unavailable', 'This film’s details couldn’t be found.');
  };

  const posterW = Math.min(width * 0.62, 280);
  const posterH = posterW * 1.5;
  const art = film.backdrop ?? film.poster;

  // Poster: springs up from small and dark, then swells and dissolves as the backdrop blooms.
  const posterScale = Animated.add(
    poster.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
    bloom.interpolate({ inputRange: [0, 1], outputRange: [0, 0.6] }),
  );
  const posterOpacity = Animated.multiply(
    poster.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
    bloom.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0], extrapolate: 'clamp' }),
  );
  const artScale = Animated.add(
    bloom.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
    drift.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1.2] }),
  );
  const artX = drift.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.04, width * 0.04] });
  const fadeUp = (v: Animated.Value, rise = 14) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }],
  });
  const logoScale = logoIn.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  return (
    <View style={styles.screen}>
      {/* The full backdrop, drifting. */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: bloom, transform: [{ translateX: artX }, { scale: artScale }] }]}>
        {art ? <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: bloom }]} pointerEvents="none">
        <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.92)']}
          locations={[0, 0.3, 0.62, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>

      {/* A glow in the film's own colours, breathing at the edges of the screen. */}
      {art ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glow }]}>
          <MaskedView style={StyleSheet.absoluteFill} maskElement={<EdgeMask />}>
            <Image source={art} style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.15 }] }]} contentFit="cover" blurRadius={30} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.18)' }]} />
          </MaskedView>
        </Animated.View>
      ) : null}

      {/* The poster moment. */}
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Animated.View style={[styles.poster, { width: posterW, height: posterH, opacity: posterOpacity, transform: [{ scale: posterScale }] }]}>
          {film.poster ? <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        </Animated.View>
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 8, minHeight: height * 0.45 }]}>
        <Animated.View style={[styles.logoBox, { opacity: logoIn, transform: [{ scale: logoScale }] }]}>
          {logo ? (
            <Image source={logo} style={styles.logo} contentFit="contain" accessibilityLabel={film.title} />
          ) : (
            <Text style={styles.title} numberOfLines={3}>{film.title}</Text>
          )}
        </Animated.View>
        <Animated.Text style={[styles.enjoy, fadeUp(ui)]}>Enjoy the show.</Animated.Text>
        <Animated.View style={[styles.buttons, fadeUp(ui, 22)]}>
          <Pressable onPress={open} style={({ pressed }) => [styles.primary, pressed && styles.pressed]} accessibilityRole="button">
            <Text style={styles.primaryText}>Film Details</Text>
          </Pressable>
          <Pressable onPress={() => router.back()} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} accessibilityRole="button">
            <Text style={styles.secondaryText}>Done</Text>
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

/** Opaque at the screen's edges, clear in the middle. */
function EdgeMask() {
  const edge = ['#000', 'rgba(0,0,0,0.35)', 'transparent'] as const;
  const at = [0, 0.4, 1] as const;
  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={edge} locations={at} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.maskH, { top: 0 }]} />
      <LinearGradient colors={edge} locations={at} start={{ x: 0, y: 1 }} end={{ x: 0, y: 0 }} style={[styles.maskH, { bottom: 0 }]} />
      <LinearGradient colors={edge} locations={at} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.maskV, { left: 0 }]} />
      <LinearGradient colors={edge} locations={at} start={{ x: 1, y: 0 }} end={{ x: 0, y: 0 }} style={[styles.maskV, { right: 0 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000', justifyContent: 'flex-end' },
  center: { alignItems: 'center', justifyContent: 'center' },
  poster: {
    borderRadius: 16, overflow: 'hidden', backgroundColor: '#111',
    shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 30, shadowOffset: { width: 0, height: 16 },
  },
  bottom: { paddingHorizontal: 28, justifyContent: 'flex-end', alignItems: 'center' },
  logoBox: { width: '100%', height: 120, alignItems: 'center', justifyContent: 'flex-end' },
  logo: { width: '86%', height: 110 },
  title: { fontFamily: fonts.serif, fontSize: 46, lineHeight: 50, color: '#fff', textAlign: 'center' },
  enjoy: { fontSize: 17, fontWeight: '500', color: 'rgba(255,255,255,0.85)', marginTop: 18 },
  buttons: { alignSelf: 'stretch', gap: 6, marginTop: 28 },
  primary: { height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 17, fontWeight: '600', color: '#000' },
  secondary: { height: 48, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 17, fontWeight: '500', color: colors.text },
  pressed: { opacity: 0.75 },
  maskH: { position: 'absolute', left: 0, right: 0, height: 70 },
  maskV: { position: 'absolute', top: 0, bottom: 0, width: 46 },
});
