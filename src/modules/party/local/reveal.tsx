import RNMaskedView from '@react-native-masked-view/masked-view';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ComponentType, type ReactElement } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, Polygon, RadialGradient, Stop, LinearGradient as SvgLinearGradient } from 'react-native-svg';

import { colors } from '@/constants/theme';

import type { DeckFilm } from '../swipe-deck';
import { imdbIdFor } from './deck';

// The package's class typings predate React 19's; it is a normal component at runtime.
const MaskedView = RNMaskedView as unknown as ComponentType<ViewProps & { maskElement: ReactElement }>;

/** The film that won, with how the room voted. */
export type Winner = { film: DeckFilm; yes: number; love: number; players: number };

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

const runtimeText = (minutes: number | null | undefined) => {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} hr${m ? ` ${m} min` : ''}` : `${m} min`;
};

// The beats, in ms from the moment the screen is dark.
const T_AMBIENT = 250;
const T_SPOT = 500;
const T_NUMERAL = 950;
const T_RISE = 1550;
const T_LAND = 1850;
const T_SHINE = 2250;
const T_TITLE = 2700;
const T_UI = 3300;

/**
 * Tonight's film, on a pedestal. Built like an Apple TV "Top Chart" No. 1 under a stage light:
 * the room goes dark, a spotlight comes up, a giant "1" settles in, the poster rises onto a lit
 * stage (with a reflection) and lands with a thud, a gloss sweeps across it, then the laurels,
 * title logo and how everyone voted. The film's own artwork drifts, blurred, far behind it all.
 * Self-contained; nothing else imports it.
 */
export function Reveal({ winner }: { winner: Winner }) {
  const { film } = winner;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [v] = useState(() => ({
    ambient: new Animated.Value(0),
    drift: new Animated.Value(0),
    spot: new Animated.Value(0),
    numeral: new Animated.Value(0),
    rise: new Animated.Value(0),
    land: new Animated.Value(0),
    shine: new Animated.Value(0),
    title: new Animated.Value(0),
    ui: new Animated.Value(0),
  }));
  const [logo, setLogo] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchLogo(film).then((url) => { if (alive) setLogo(url); });
    return () => { alive = false; };
  }, [film]);

  useEffect(() => {
    const native = { useNativeDriver: true } as const;
    const at = (ms: number, fn: () => void) => setTimeout(fn, ms);
    const timers = [
      at(T_AMBIENT, () => {
        Animated.timing(v.ambient, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), ...native }).start();
        Animated.loop(Animated.sequence([
          Animated.timing(v.drift, { toValue: 1, duration: 18000, easing: Easing.inOut(Easing.sin), ...native }),
          Animated.timing(v.drift, { toValue: 0, duration: 18000, easing: Easing.inOut(Easing.sin), ...native }),
        ])).start();
      }),
      at(T_SPOT, () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
        Animated.timing(v.spot, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), ...native }).start(() => {
          // The stage light breathes, very gently.
          Animated.loop(Animated.sequence([
            Animated.timing(v.spot, { toValue: 0.78, duration: 2600, easing: Easing.inOut(Easing.sin), ...native }),
            Animated.timing(v.spot, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), ...native }),
          ])).start();
        });
      }),
      at(T_NUMERAL, () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        Animated.spring(v.numeral, { toValue: 1, damping: 16, stiffness: 140, ...native }).start();
      }),
      at(T_RISE, () => {
        Animated.spring(v.rise, { toValue: 1, damping: 13, stiffness: 150, mass: 1, ...native }).start();
      }),
      at(T_LAND, () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        Animated.timing(v.land, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), ...native }).start();
      }),
      at(T_SHINE, () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Animated.timing(v.shine, { toValue: 1, duration: 950, easing: Easing.inOut(Easing.cubic), ...native }).start();
      }),
      at(T_TITLE, () => {
        Animated.timing(v.title, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), ...native }).start();
      }),
      at(T_UI, () => {
        Animated.timing(v.ui, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), ...native }).start();
      }),
    ];
    return () => {
      timers.forEach(clearTimeout);
      Object.values(v).forEach((x) => x.stopAnimation());
    };
  }, [v]);

  const open = async () => {
    const id = await imdbIdFor(film);
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
    else Alert.alert('Details Unavailable', 'This film’s details couldn’t be found.');
  };

  // Sizes: the poster takes about two fifths of the screen's height.
  const posterW = Math.round(Math.min(width * 0.5, (height * 0.4) / 1.5));
  const posterH = Math.round(posterW * 1.5);
  const numeralSize = Math.round(posterH * 0.86);
  const stageW = Math.round(posterW * 2.1);
  const art = film.backdrop ?? film.poster;

  const votes = winner.yes === winner.players ? 'Everyone said yes' : `${winner.yes} of ${winner.players} said yes`;
  const loved = winner.love ? (winner.love === 1 ? 'Loved by 1' : `Loved by ${winner.love}`) : null;
  const meta = [film.year, film.genres[0], runtimeText(film.runtimeMinutes)].filter(Boolean).join(' · ');

  // Motion.
  const artScale = v.drift.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1.38] });
  const artX = v.drift.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.05, width * 0.05] });
  const numeralScale = v.numeral.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] });
  const numeralX = v.numeral.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] });
  const riseY = v.rise.interpolate({ inputRange: [0, 1], outputRange: [posterH * 0.45, 0] });
  const riseScale = v.rise.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] });
  const riseOpacity = v.rise.interpolate({ inputRange: [0, 0.35], outputRange: [0, 1], extrapolate: 'clamp' });
  const shineX = v.shine.interpolate({ inputRange: [0, 1], outputRange: [-posterW * 1.4, posterW * 1.4] });
  const landScale = v.land.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.7, 1.08, 1] });
  const fadeUp = (x: Animated.Value, rise = 12) => ({
    opacity: x,
    transform: [{ translateY: x.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }],
  });

  return (
    <View style={styles.screen}>
      {/* Far back: the film's own colours, blurred and drifting. */}
      {art ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(v.ambient, 0.55) }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: artX }, { scale: artScale }] }]}>
            <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={36} />
          </Animated.View>
        </Animated.View>
      ) : null}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0.2)', 'rgba(0,0,0,0.75)', '#000']}
        locations={[0, 0.35, 0.68, 1]} style={StyleSheet.absoluteFill} />

      {/* The stage. */}
      <View style={[styles.stage, { paddingTop: insets.top + 24 }]}>
        {/* Nudged right so the "1" and the poster sit centred together. */}
        <View style={{ width, height: posterH + 70, alignItems: 'center', transform: [{ translateX: posterW * 0.22 }] }}>
          {/* Spotlight from above. */}
          <Animated.View pointerEvents="none" style={[styles.spot, { width, height: posterH + 70 + insets.top + 24, top: -(insets.top + 24), opacity: v.spot }]}>
            <Svg width={width} height={posterH + 70 + insets.top + 24}>
              <Defs>
                <SvgLinearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#fff" stopOpacity={0.22} />
                  <Stop offset="1" stopColor="#fff" stopOpacity={0} />
                </SvgLinearGradient>
                <RadialGradient id="floor" cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0" stopColor="#fff" stopOpacity={0.4} />
                  <Stop offset="0.55" stopColor={colors.accent} stopOpacity={0.12} />
                  <Stop offset="1" stopColor="#fff" stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Polygon
                points={`${width / 2 - 24},0 ${width / 2 + 24},0 ${width / 2 + stageW / 2},${posterH + 70 + insets.top} ${width / 2 - stageW / 2},${posterH + 70 + insets.top}`}
                fill="url(#beam)"
              />
              <Ellipse cx={width / 2} cy={posterH + 24 + insets.top + 24} rx={stageW / 2} ry={22} fill="url(#floor)" />
            </Svg>
          </Animated.View>

          {/* The "1", Apple TV Top Chart style, standing behind the poster. */}
          <Animated.View pointerEvents="none"
            style={[styles.numeralWrap, { height: posterH + 20, right: width / 2 + posterW * 0.4, opacity: v.numeral, transform: [{ translateX: numeralX }, { scale: numeralScale }] }]}>
            <MaskedView style={{ height: numeralSize * 1.05, width: numeralSize * 0.62, marginBottom: -numeralSize * 0.16 }}
              maskElement={<Text style={[styles.numeral, { fontSize: numeralSize, lineHeight: numeralSize * 1.05 }]}>1</Text>}>
              <LinearGradient colors={['#FFFFFF', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.06)']} locations={[0, 0.55, 1]}
                style={StyleSheet.absoluteFill} />
            </MaskedView>
          </Animated.View>

          {/* The poster on its stage, with a reflection on the floor. */}
          <Animated.View style={{ marginTop: 20, opacity: riseOpacity, transform: [{ translateY: riseY }, { scale: riseScale }] }}>
            <View style={[styles.poster, { width: posterW, height: posterH }]}>
              {film.poster ? <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              <Animated.View pointerEvents="none" style={[styles.shine, { width: posterW * 0.55, height: posterH * 1.6, transform: [{ translateX: shineX }, { rotate: '18deg' }] }]}>
                <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.38)', 'rgba(255,255,255,0)']}
                  start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
              </Animated.View>
            </View>
            {film.poster ? (
              <Animated.View pointerEvents="none" style={{ height: 46, overflow: 'hidden', marginTop: 3, opacity: v.land }}>
                <MaskedView style={{ width: posterW, height: 46 }}
                  maskElement={<LinearGradient colors={['rgba(0,0,0,0.32)', 'transparent']} style={StyleSheet.absoluteFill} />}>
                  <Image source={film.poster} style={{ width: posterW, height: posterH, transform: [{ scaleY: -1 }] }}
                    contentFit="cover" />
                </MaskedView>
              </Animated.View>
            ) : null}
          </Animated.View>

          {/* A ring of light where it lands. */}
          <Animated.View pointerEvents="none" style={[styles.landRing, { width: stageW * 0.8, left: (width - stageW * 0.8) / 2, top: posterH + 22, opacity: Animated.multiply(v.land, v.spot), transform: [{ scaleX: landScale }] }]} />
        </View>
      </View>

      {/* Title and votes. */}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={{ alignItems: 'center', alignSelf: 'stretch' }}>
        <Animated.View style={[styles.laurels, fadeUp(v.title, 8)]}>
          <SymbolView name="laurel.leading" size={22} tintColor={colors.accent} />
          <Text style={styles.eyebrow}>NO. 1 TONIGHT</Text>
          <SymbolView name="laurel.trailing" size={22} tintColor={colors.accent} />
        </Animated.View>
        <Animated.View style={[styles.logoBox, fadeUp(v.title, 10)]}>
          {logo ? (
            <Image source={logo} style={styles.logo} contentFit="contain" accessibilityLabel={film.title} />
          ) : (
            <Text style={styles.title} numberOfLines={2} adjustsFontSizeToFit>{film.title}</Text>
          )}
        </Animated.View>
        <Animated.View style={[{ alignItems: 'center', gap: 4 }, fadeUp(v.ui)]}>
          <View style={styles.voteRow}>
            <SymbolView name="person.2.fill" size={14} tintColor={colors.text} />
            <Text style={styles.votes}>{votes}</Text>
            {loved ? (
              <>
                <Text style={styles.dot}>·</Text>
                <SymbolView name="heart.fill" size={12} tintColor="#FF375F" />
                <Text style={styles.votes}>{loved}</Text>
              </>
            ) : null}
          </View>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        </Animated.View>
        </View>
        <Animated.View style={[styles.buttons, fadeUp(v.ui, 18)]}>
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  stage: { alignItems: 'center' },
  spot: { position: 'absolute', left: 0 },
  numeralWrap: { position: 'absolute', top: 0, justifyContent: 'flex-end' },
  numeral: { fontWeight: '900', letterSpacing: -8, color: '#000', textAlign: 'right' },
  poster: {
    borderRadius: 14, overflow: 'hidden', backgroundColor: '#161616',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)',
    shadowColor: '#000', shadowOpacity: 0.7, shadowRadius: 24, shadowOffset: { width: 0, height: 14 },
  },
  shine: { position: 'absolute', top: '-30%', left: '22%' },
  landRing: {
    position: 'absolute', height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.55)',
    shadowColor: '#fff', shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 },
  },
  bottom: { flex: 1, justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 28, paddingTop: 6 },
  laurels: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrow: { fontSize: 13, fontWeight: '700', letterSpacing: 2, color: colors.accent },
  logoBox: { width: '100%', height: 84, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  logo: { width: '80%', height: 76 },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.6, color: '#fff', textAlign: 'center' },
  voteRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  votes: { fontSize: 15, fontWeight: '600', color: colors.text },
  dot: { fontSize: 15, color: colors.textSecondary },
  meta: { fontSize: 14, color: colors.textSecondary },
  buttons: { alignSelf: 'stretch', gap: 4, marginTop: 22 },
  primary: { height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 17, fontWeight: '600', color: '#000' },
  secondary: { height: 46, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 17, fontWeight: '500', color: colors.text },
  pressed: { opacity: 0.75 },
});
