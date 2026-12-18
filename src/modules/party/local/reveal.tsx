import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Alert, Animated, Easing, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, LinearGradient as SvgGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors, haptics, imageCache } from '@/design';
import { getFilm } from '@/lib/api';
import { openWhereToWatch } from '@/modules/film-where-to-watch';
import { useLog } from '@/lib/store';

import type { DeckFilm } from '../swipe-deck';
import { leavePartyPage } from '../leave';
import { imdbIdFor } from './deck';

/** The film that won, with how the room voted. */
export type Winner = {
  film: DeckFilm; yes: number; love: number; players: number; fans?: string[];
  /** Everyone at the table, in seat order, and whether each one picked this film (The Spotlight). */
  everyone?: string[]; picks?: boolean[];
};

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
const GOLD = colors.gold;
const GOLD_SOFT = 'rgba(232,185,106,';

async function tmdbIdOf(film: DeckFilm): Promise<number | null> {
  if (film.tmdbId) return film.tmdbId;
  if (!TMDB_KEY || !film.imdbID) return null;
  try {
    const res = await fetch(`https://api.themoviedb.org/3/find/${film.imdbID}?external_source=imdb_id&api_key=${TMDB_KEY}`);
    const data = (await res.json()) as { movie_results?: { id: number }[] };
    return data.movie_results?.[0]?.id ?? null;
  } catch {
    return null;
  }
}

/** The film's title treatment (its logo) from TMDB, English or language-free, if it has one. */
async function fetchLogo(film: DeckFilm): Promise<string | null> {
  if (!TMDB_KEY) return null;
  try {
    const id = await tmdbIdOf(film);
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

/** Avatar colours, Apple Contacts style. */
const AVATAR = [['#FF9F0A', '#FF6A00'], ['#64D2FF', '#0A84FF'], ['#BF5AF2', '#8E44EC'], ['#30D158', '#1E9E46'], ['#FF6482', '#E0245E']] as const;

// The beats, in ms from the moment the screen is dark.
const T = { ambient: 200, rays: 350, ring: 650, pedestal: 950, poster: 1300, land: 1620, shine: 1950, title: 2350, consensus: 2750, ui: 3500 };

/**
 * The winner, presented like a premiere: light comes up, a ring of light sweeps in, a pedestal
 * rises, and the poster settles onto it with a thud. Its rim catches the light, then "The Winner",
 * the party's verdict and what to do next. Tap the poster for the film's page.
 * Self-contained; nothing else imports it.
 */
export function Reveal({ winner }: { winner: Winner }) {
  const { film } = winner;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const log = useLog();
  const [v] = useState(() => ({
    ambient: new Animated.Value(0),
    drift: new Animated.Value(0),
    rays: new Animated.Value(0),
    ring: new Animated.Value(0),
    pedestal: new Animated.Value(0),
    poster: new Animated.Value(0),
    land: new Animated.Value(0),
    rim: new Animated.Value(0),
    shine: new Animated.Value(0),
    title: new Animated.Value(0),
    consensus: new Animated.Value(0),
    check: new Animated.Value(0),
    ui: new Animated.Value(0),
  }));
  const fans = winner.fans?.length ? winner.fans : [];
  const [avatars] = useState(() => fans.slice(0, 5).map(() => new Animated.Value(0)));
  const [logo, setLogo] = useState<string | null>(null);
  const [imdbID, setImdbID] = useState<string | null>(film.imdbID ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchLogo(film).then((url) => { if (alive) setLogo(url); });
    if (!film.imdbID) imdbIdFor(film).then((id) => { if (alive && id) setImdbID(id); });
    return () => { alive = false; };
  }, [film]);

  useEffect(() => {
    const native = { useNativeDriver: true } as const;
    const at = (ms: number, fn: () => void) => setTimeout(fn, ms);
    const fade = (x: Animated.Value, duration: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(x, { toValue: 1, duration, easing, ...native });
    const timers = [
      at(T.ambient, () => {
        fade(v.ambient, 1600).start();
        Animated.loop(Animated.sequence([
          Animated.timing(v.drift, { toValue: 1, duration: 18000, easing: Easing.inOut(Easing.sin), ...native }),
          Animated.timing(v.drift, { toValue: 0, duration: 18000, easing: Easing.inOut(Easing.sin), ...native }),
        ])).start();
      }),
      at(T.rays, () => fade(v.rays, 1200).start()),
      at(T.ring, () => {
        haptics.tap();
        Animated.spring(v.ring, { toValue: 1, damping: 18, stiffness: 90, ...native }).start();
      }),
      at(T.pedestal, () => {
        haptics.press();
        Animated.spring(v.pedestal, { toValue: 1, damping: 16, stiffness: 140, ...native }).start();
      }),
      at(T.poster, () => Animated.spring(v.poster, { toValue: 1, damping: 14, stiffness: 160, mass: 1.1, ...native }).start()),
      at(T.land, () => {
        haptics.thud();
        Animated.sequence([
          Animated.timing(v.land, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), ...native }),
          Animated.timing(v.land, { toValue: 0.55, duration: 900, easing: Easing.out(Easing.cubic), ...native }),
        ]).start();
      }),
      at(T.shine, () => {
        haptics.success();
        fade(v.rim, 700).start(() => {
          Animated.loop(Animated.sequence([
            Animated.timing(v.rim, { toValue: 0.6, duration: 2400, easing: Easing.inOut(Easing.sin), ...native }),
            Animated.timing(v.rim, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.sin), ...native }),
          ])).start();
        });
        Animated.timing(v.shine, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.cubic), ...native }).start();
      }),
      at(T.title, () => fade(v.title, 800).start()),
      at(T.consensus, () => {
        fade(v.consensus, 600).start();
        avatars.forEach((a, i) => {
          setTimeout(() => {
            haptics.press();
            Animated.spring(a, { toValue: 1, damping: 11, stiffness: 260, ...native }).start();
          }, 200 + i * 130);
        });
        setTimeout(() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid);
          Animated.spring(v.check, { toValue: 1, damping: 10, stiffness: 240, ...native }).start();
        }, 260 + avatars.length * 130);
      }),
      at(T.ui, () => fade(v.ui, 700).start()),
    ];
    return () => {
      timers.forEach(clearTimeout);
      Object.values(v).forEach((x) => x.stopAnimation());
    };
  }, [v, avatars]);

  const openDetails = async () => {
    const id = imdbID ?? (await imdbIdFor(film));
    if (id) router.push({ pathname: '/film/[id]', params: { id } });
    else Alert.alert('Details Unavailable', 'This film’s details couldn’t be found.');
  };

  const whereToWatch = async () => {
    haptics.select();
    if (openWhereToWatch({ imdbID, tmdbId: film.tmdbId ?? null, title: film.title })) return;
    const id = await tmdbIdOf(film);
    const url = id
      ? `https://www.themoviedb.org/movie/${id}/watch`
      : `https://www.justwatch.com/search?q=${encodeURIComponent(film.title)}`;
    Linking.openURL(url).catch(() => Alert.alert('Couldn’t Open', 'Try again in a moment.'));
  };

  const listed = imdbID ? log.get(imdbID) : undefined;
  const addToList = async () => {
    if (!imdbID || listed || saving) return;
    setSaving(true);
    try {
      const details = await getFilm(imdbID);
      log.update(details, { status: 'watchlist' });
      haptics.success();
    } catch {
      Alert.alert('Couldn’t Add', 'Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  // Layout: the poster gets whatever height is left after everything else.
  const reserved = insets.top + 112 + 86 + 20 + 74 + 18 + 56 + Math.max(insets.bottom, 16) + 20;
  const posterH = Math.round(Math.max(220, Math.min(width * 0.66 * 1.5, height - reserved)));
  const posterW = Math.round(posterH / 1.5);
  const stageW = width;
  const stageH = posterH + 86;
  const pedTopW = posterW * 1.55;
  const pedBaseW = posterW * 2.05;
  const pedY = posterH - 6; // where the pedestal's top surface sits
  const ringRx = width * 0.72;
  const ringRy = posterH * 0.3;
  const ringCy = posterH * 0.32;

  const art = film.backdrop ?? film.poster;
  const votes = winner.yes === winner.players ? 'Everyone voted yes.' : `${winner.yes} of ${winner.players} voted yes.`;

  // Motion.
  const artScale = v.drift.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1.38] });
  const artX = v.drift.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.04, width * 0.04] });
  const ringScale = v.ring.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const ringY = v.ring.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] });
  const pedY0 = v.pedestal.interpolate({ inputRange: [0, 1], outputRange: [60, 0] });
  const posterY = v.poster.interpolate({ inputRange: [0, 1], outputRange: [-46, 0] });
  const posterScale = v.poster.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] });
  const posterOpacity = v.poster.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' });
  const shineX = v.shine.interpolate({ inputRange: [0, 1], outputRange: [-posterW * 1.5, posterW * 1.5] });
  const fadeUp = (x: Animated.Value, rise = 12) => ({
    opacity: x,
    transform: [{ translateY: x.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }],
  });

  return (
    <View style={styles.screen}>
      {/* Far back: the film's own colours, blurred and drifting. */}
      {art ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(v.ambient, 0.4) }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: artX }, { scale: artScale }] }]}>
            <Image cachePolicy={imageCache} source={art} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />
          </Animated.View>
        </Animated.View>
      ) : null}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.8)', '#000']}
        locations={[0, 0.45, 0.75, 1]} style={StyleSheet.absoluteFill} />
      {/* Light falling from above. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v.rays }]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="rays" cx="50%" cy="0%" rx="50%" ry="100%">
              <Stop offset="0" stopColor={GOLD} stopOpacity={0.34} />
              <Stop offset="0.45" stopColor={GOLD} stopOpacity={0.08} />
              <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={width / 2} cy={0} rx={width * 0.5} ry={height * 0.62} fill="url(#rays)" />
        </Svg>
      </Animated.View>

      <View style={{ paddingTop: insets.top + 8, alignItems: 'center' }}>
        {/* Emblem and title. */}
        <Animated.View style={[styles.emblem, fadeUp(v.title, -10)]}>
          <SymbolView name="laurel.leading" size={34} tintColor={GOLD} />
          <View style={styles.medal}>
            <LinearGradient colors={['#F6D79B', '#C8913F']} style={StyleSheet.absoluteFill} />
            <Text style={styles.medalText}>1</Text>
          </View>
          <SymbolView name="laurel.trailing" size={34} tintColor={GOLD} />
        </Animated.View>
        <Animated.View style={[styles.winnerRow, fadeUp(v.title, -6)]}>
          <View style={styles.hair} />
          <Text style={styles.winner}>THE WINNER</Text>
          <View style={styles.hair} />
        </Animated.View>

        {/* The stage: ring of light, pedestal, poster. */}
        <View style={{ width: stageW, height: stageH, marginTop: 18 }}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v.ring, transform: [{ translateY: ringY }, { scale: ringScale }] }]}>
            <Svg width={stageW} height={stageH}>
              <Defs>
                <SvgGradient id="ring" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#8C6A3A" stopOpacity={0.15} />
                  <Stop offset="0.25" stopColor="#F3D7A6" stopOpacity={0.85} />
                  <Stop offset="0.5" stopColor="#6E5634" stopOpacity={0.6} />
                  <Stop offset="0.75" stopColor="#F3D7A6" stopOpacity={0.85} />
                  <Stop offset="1" stopColor="#8C6A3A" stopOpacity={0.15} />
                </SvgGradient>
              </Defs>
              <Ellipse cx={stageW / 2} cy={ringCy} rx={ringRx} ry={ringRy} stroke="url(#ring)" strokeWidth={10} fill="none" />
              <Ellipse cx={stageW / 2} cy={ringCy - 4} rx={ringRx - 2} ry={ringRy - 3} stroke="rgba(255,240,210,0.45)" strokeWidth={1} fill="none" />
            </Svg>
          </Animated.View>

          {/* Pedestal. */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v.pedestal, transform: [{ translateY: pedY0 }] }]}>
            <Svg width={stageW} height={stageH}>
              <Defs>
                <SvgGradient id="side" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#141210" />
                  <Stop offset="0.5" stopColor="#4A3C2A" />
                  <Stop offset="1" stopColor="#141210" />
                </SvgGradient>
                <RadialGradient id="top" cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0" stopColor="#5C4A33" />
                  <Stop offset="1" stopColor="#1A1714" />
                </RadialGradient>
                <RadialGradient id="floor" cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0" stopColor={GOLD} stopOpacity={0.28} />
                  <Stop offset="1" stopColor={GOLD} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              {/* Glow on the floor and faint rings. */}
              <Ellipse cx={stageW / 2} cy={pedY + 58} rx={pedBaseW * 0.75} ry={34} fill="url(#floor)" />
              <Ellipse cx={stageW / 2} cy={pedY + 56} rx={pedBaseW * 0.62} ry={22} stroke={`${GOLD_SOFT}0.25)`} strokeWidth={1} fill="none" />
              {/* Lower tier. */}
              <Rect x={(stageW - pedBaseW) / 2} y={pedY + 30} width={pedBaseW} height={16} fill="url(#side)" />
              <Ellipse cx={stageW / 2} cy={pedY + 46} rx={pedBaseW / 2} ry={12} fill="#141210" />
              <Ellipse cx={stageW / 2} cy={pedY + 30} rx={pedBaseW / 2} ry={12} fill="url(#top)" stroke={`${GOLD_SOFT}0.6)`} strokeWidth={1} />
              {/* Upper tier. */}
              <Rect x={(stageW - pedTopW) / 2} y={pedY + 6} width={pedTopW} height={20} fill="url(#side)" />
              <Ellipse cx={stageW / 2} cy={pedY + 26} rx={pedTopW / 2} ry={10} fill="#1A1714" />
              <Ellipse cx={stageW / 2} cy={pedY + 6} rx={pedTopW / 2} ry={10} fill="url(#top)" stroke={`${GOLD_SOFT}0.9)`} strokeWidth={1.2} />
            </Svg>
          </Animated.View>
          {/* The light where the poster touches down. */}
          <Animated.View pointerEvents="none" style={[styles.touchdown, {
            left: (stageW - pedTopW) / 2, width: pedTopW, top: pedY - 4, opacity: v.land,
          }]}>
            <LinearGradient colors={[`${GOLD_SOFT}0)`, `${GOLD_SOFT}0.95)`, `${GOLD_SOFT}0)`]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill} />
          </Animated.View>

          {/* Poster. */}
          <Animated.View style={[styles.posterWrap, {
            left: (stageW - posterW) / 2, width: posterW, height: posterH,
            opacity: posterOpacity, transform: [{ translateY: posterY }, { scale: posterScale }],
          }]}>
            <Animated.View style={[styles.rimGlow, { width: posterW, height: posterH, opacity: v.rim }]} />
            <Pressable onPress={openDetails} accessibilityRole="button" accessibilityLabel={`${film.title}, film details`}
              style={[styles.poster, { width: posterW, height: posterH }]}>
              {film.poster ? <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.65)']} locations={[0.62, 1]} style={StyleSheet.absoluteFill} />
              <Animated.View pointerEvents="none" style={[styles.shine, { width: posterW * 0.5, height: posterH * 1.6, transform: [{ translateX: shineX }, { rotate: '18deg' }] }]}>
                <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,244,225,0.35)', 'rgba(255,255,255,0)']}
                  start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
              </Animated.View>
              <Animated.View style={[styles.logoBox, { opacity: v.title }]}>
                {logo ? (
                  <Image cachePolicy={imageCache} source={logo} style={styles.logo} contentFit="contain" accessibilityLabel={film.title} />
                ) : (
                  <Text style={styles.posterTitle} numberOfLines={2} adjustsFontSizeToFit>{film.title.toUpperCase()}</Text>
                )}
              </Animated.View>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rim, { opacity: v.rim }]} />
            </Pressable>
          </Animated.View>
        </View>
      </View>

      {/* Verdict and actions. */}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>
        <Animated.View style={[styles.consensus, fadeUp(v.consensus, 16)]}>
          <BlurView intensity={30} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
          <View style={styles.avatars}>
            {fans.slice(0, 5).map((name, i) => (
              <Animated.View key={`${name}-${i}`} style={[styles.avatar, { marginLeft: i ? -12 : 0, zIndex: 10 - i, transform: [{ scale: avatars[i] }] }]}>
                <LinearGradient colors={AVATAR[i % AVATAR.length]} style={StyleSheet.absoluteFill} />
                <Text style={styles.avatarText}>{name.trim().charAt(0).toUpperCase() || '?'}</Text>
              </Animated.View>
            ))}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.consensusTitle}>Party Consensus</Text>
            <Text style={styles.consensusText} numberOfLines={1}>{votes}</Text>
          </View>
          <Animated.View style={[styles.check, { opacity: v.check, transform: [{ scale: v.check }] }]}>
            <SymbolView name="checkmark" size={16} weight="semibold" tintColor={GOLD} />
          </Animated.View>
        </Animated.View>

        <Animated.View style={[styles.actions, fadeUp(v.ui, 18)]}>
          <Pressable onPress={whereToWatch} style={({ pressed }) => [styles.primary, pressed && styles.pressed]} accessibilityRole="button">
            <SymbolView name="play.fill" size={16} tintColor="#111" />
            <Text style={styles.primaryText}>Where to Watch</Text>
          </Pressable>
          <Pressable onPress={addToList} disabled={!!listed || saving} accessibilityRole="button"
            accessibilityLabel={listed ? 'In My Movies' : 'Add to My List'}
            style={({ pressed }) => [styles.glassPill, pressed && styles.pressed]}>
            <BlurView intensity={30} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
            <SymbolView name={listed ? 'checkmark' : 'plus'} size={15} weight="medium" tintColor={colors.text} />
            <Text style={styles.glassText}>My List</Text>
          </Pressable>
          <Pressable onPress={openDetails} accessibilityRole="button" accessibilityLabel="Film details"
            style={({ pressed }) => [styles.glassRound, pressed && styles.pressed]}>
            <BlurView intensity={30} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
            <SymbolView name="info" size={17} weight="medium" tintColor={colors.text} />
          </Pressable>
        </Animated.View>
      </View>

      <Pressable onPress={leavePartyPage} hitSlop={12} accessibilityRole="button" accessibilityLabel="Done"
        style={[styles.close, { top: insets.top + 6 }]}>
        <BlurView intensity={40} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
        <SymbolView name="chevron.left" size={15} weight="semibold" tintColor={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  emblem: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  medal: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  medalText: { fontSize: 19, fontWeight: '900', color: '#2A1D08' },
  winnerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 },
  hair: { width: 36, height: StyleSheet.hairlineWidth, backgroundColor: `${GOLD_SOFT}0.7)` },
  winner: { fontSize: 15, fontWeight: '500', letterSpacing: 7, color: GOLD },
  posterWrap: { position: 'absolute', top: 0 },
  rimGlow: {
    position: 'absolute', borderRadius: 18, backgroundColor: '#111',
    shadowColor: colors.warmLight, shadowOpacity: 0.85, shadowRadius: 26, shadowOffset: { width: 0, height: 0 },
  },
  poster: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#161616' },
  rim: { borderRadius: 18, borderWidth: 1.4, borderColor: 'rgba(255,226,180,0.85)' },
  shine: { position: 'absolute', top: '-30%', left: '25%' },
  logoBox: { position: 'absolute', left: 14, right: 14, bottom: 16, height: 64, alignItems: 'center', justifyContent: 'flex-end' },
  logo: { width: '90%', height: 60 },
  posterTitle: { fontSize: 22, fontWeight: '600', letterSpacing: 5, color: '#F5F0E6', textAlign: 'center' },
  touchdown: { position: 'absolute', height: 8, borderRadius: 4 },
  bottom: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 20, gap: 18 },
  consensus: {
    flexDirection: 'row', alignItems: 'center', gap: 14, height: 74, paddingHorizontal: 16, borderRadius: 22, overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)',
  },
  avatars: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 40, height: 40, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#1A1A1C',
  },
  avatarText: { fontSize: 16, fontWeight: '700', color: '#fff' },
  consensusTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  consensusText: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  check: {
    width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: GOLD, alignItems: 'center', justifyContent: 'center',
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  primary: {
    flex: 1, height: 56, borderRadius: 28, backgroundColor: colors.primaryFill, flexDirection: 'row', gap: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  primaryText: { fontSize: 17, fontWeight: '600', color: '#111' },
  glassPill: {
    height: 56, paddingHorizontal: 18, borderRadius: 28, overflow: 'hidden', flexDirection: 'row', gap: 6,
    alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)',
  },
  glassText: { fontSize: 16, fontWeight: '500', color: colors.text },
  glassRound: {
    width: 56, height: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)',
  },
  pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  close: {
    position: 'absolute', left: 16, width: 36, height: 36, borderRadius: 18, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
});
