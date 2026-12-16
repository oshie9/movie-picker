import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, fonts, radius, space } from '@/constants/theme';
import { formatRuntime, getFilm } from '@/lib/api';
import type { PartyFilm } from '@/lib/social-types';

type Props = {
  /** Films still to swipe, top card first. */
  films: PartyFilm[];
  onVote: (film: PartyFilm, liked: boolean) => void;
};

const loglines = new Map<string, string | null>();

export function SwipeDeck({ films, onVote }: Props) {
  const { width } = useWindowDimensions();
  const [pan] = useState(() => new Animated.ValueXY());
  const top = films[0];
  const next = films[1];
  const threshold = width * 0.28;

  const fling = (liked: boolean) => {
    const film = top;
    if (!film) return;
    Haptics.impactAsync(liked ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
    Animated.timing(pan, {
      toValue: { x: (liked ? 1 : -1) * width * 1.4, y: 40 },
      duration: 220,
      useNativeDriver: true,
    }).start(() => {
      onVote(film, liked);
      pan.setValue({ x: 0, y: 0 });
    });
  };

  const responder = PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderMove: (_, g) => pan.setValue({ x: g.dx, y: g.dy * 0.3 }),
        onPanResponderRelease: (_, g) => {
          if (g.dx > threshold || g.vx > 0.8) fling(true);
          else if (g.dx < -threshold || g.vx < -0.8) fling(false);
          else Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, friction: 6 }).start();
        },
        onPanResponderTerminate: () =>
          Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true }).start(),
  });

  if (!top) return null;

  const rotate = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: ['-14deg', '0deg', '14deg'] });
  const likeOpacity = pan.x.interpolate({ inputRange: [20, threshold], outputRange: [0, 1], extrapolate: 'clamp' });
  const nopeOpacity = pan.x.interpolate({ inputRange: [-threshold, -20], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <View style={styles.wrap}>
      <View style={styles.stack}>
        {next ? (
          <View style={[styles.card, styles.behind]}>
            <Card film={next} />
          </View>
        ) : null}
        <Animated.View
          key={top.imdb_id}
          {...responder.panHandlers}
          style={[styles.card, { transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate }] }]}>
          <Card film={top} />
          <Animated.View style={[styles.stamp, styles.stampLike, { opacity: likeOpacity }]}>
            <Text style={[styles.stampText, { color: '#30D158' }]}>WATCH</Text>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.stampNope, { opacity: nopeOpacity }]}>
            <Text style={[styles.stampText, { color: '#FF453A' }]}>SKIP</Text>
          </Animated.View>
        </Animated.View>
      </View>
      <View style={styles.buttons}>
        <Pressable onPress={() => fling(false)} style={[styles.round, styles.nope]} accessibilityRole="button"
          accessibilityLabel={`Skip ${top.title}`}>
          <Text style={[styles.roundText, { color: '#FF453A' }]}>✕</Text>
        </Pressable>
        <Pressable onPress={() => fling(true)} style={[styles.round, styles.like]} accessibilityRole="button"
          accessibilityLabel={`Watch ${top.title}`}>
          <Text style={[styles.roundText, { color: colors.onAccent }]}>♥</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Card({ film }: { film: PartyFilm }) {
  const [logline, setLogline] = useState<string | null | undefined>(loglines.get(film.imdb_id));

  useEffect(() => {
    if (loglines.has(film.imdb_id)) return;
    let cancelled = false;
    getFilm(film.imdb_id)
      .then((f) => {
        loglines.set(film.imdb_id, f.logline);
        if (!cancelled) setLogline(f.logline);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [film.imdb_id]);

  const meta = [film.year, film.genres.slice(0, 2).join(', '), formatRuntime(film.runtime_minutes)].filter(Boolean).join(' · ');
  return (
    <View style={styles.cardInner}>
      {film.poster ? <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
      <LinearGradient colors={['rgba(11,11,13,0)', 'rgba(11,11,13,0.8)', 'rgba(11,11,13,0.97)']}
        locations={[0.35, 0.65, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.cardBody}>
        {film.reason ? <Text style={styles.reason}>{film.reason.toUpperCase()}</Text> : null}
        <Text style={styles.title} numberOfLines={2}>{film.title}</Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        {logline ? <Text style={styles.logline} numberOfLines={3}>{logline}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  stack: { flex: 1 },
  card: { ...StyleSheet.absoluteFill, borderRadius: radius.lg + 8, overflow: 'hidden', backgroundColor: colors.surface },
  behind: { transform: [{ scale: 0.95 }, { translateY: 14 }], opacity: 0.7 },
  cardInner: { flex: 1, justifyContent: 'flex-end' },
  cardBody: { padding: space.xl, gap: 6 },
  reason: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.accent },
  title: { fontFamily: fonts.serif, fontSize: 36, lineHeight: 39, color: colors.text },
  meta: { fontSize: 14, color: '#D1D1D6' },
  logline: { fontSize: 15, lineHeight: 21, color: '#E4E4E8', marginTop: 4 },
  stamp: { position: 'absolute', top: 36, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 3, borderRadius: 8 },
  stampLike: { left: 24, borderColor: '#30D158', transform: [{ rotate: '-12deg' }] },
  stampNope: { right: 24, borderColor: '#FF453A', transform: [{ rotate: '12deg' }] },
  stampText: { fontSize: 28, fontWeight: '900', letterSpacing: 2 },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 36, paddingVertical: space.xl },
  round: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  nope: { backgroundColor: colors.surfaceRaised },
  like: { backgroundColor: colors.accent },
  roundText: { fontSize: 28, fontWeight: '800' },
});
