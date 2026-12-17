import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { colors, haptics, imageCache, PressableScale, radius, space, spring, TILE_PRESS_SCALE, type, WatchedMark } from '@/design';

import type { FinalCard } from './final-three';

/** One picked film on the leaderboard, with who picked it. */
export type RankedCard = FinalCard & { rank: number; tied: boolean; fans: { name: string; love: boolean }[] };

/** Competition ranking on votes: equal votes share a rank (1, 1, 3). Hearts only break the order, not the rank. */
export function rankCards(cards: FinalCard[], players: string[], choices: Record<string, string>[]): RankedCard[] {
  return cards.map((c) => {
    const rank = 1 + cards.filter((o) => o.yes > c.yes).length;
    const tied = cards.some((o) => o !== c && o.yes === c.yes);
    const fans = players
      .map((name, i) => ({ name, choice: choices[i]?.[c.film.key] }))
      .filter((p) => p.choice === 'yes' || p.choice === 'love')
      .map((p) => ({ name: p.name, love: p.choice === 'love' }));
    return { ...c, rank, tied, fans };
  });
}

const runtime = (m?: number | null) => (m ? (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`) : null);

/** Each step down the list gets a little smaller and quieter. Rank 1 is the hero. */
function tier(rank: number) {
  if (rank === 1) return { poster: 104, opacity: 1 };
  if (rank === 2) return { poster: 72, opacity: 0.96 };
  if (rank === 3) return { poster: 64, opacity: 0.9 };
  return { poster: 56, opacity: 0.82 };
}

/** Entrance: rows deal in from the top on a soft spring, one beat apart (Reanimated, UI thread). */
const enter = (i: number) => FadeInDown.springify().damping(20).stiffness(170).mass(1).delay(120 + i * 70);

/**
 * Every film anyone picked, ranked by votes. The most-picked sits at the top as a large lit hero;
 * each row below is smaller and quieter. Tap to choose a row (the warm rim moves to it), tap it
 * again or long-press to open its details. Self-contained: the carousel still works without it.
 */
export function Leaderboard({ cards, players, selected, onSelect, onOpen }: {
  cards: RankedCard[];
  players: number;
  selected: number;
  onSelect: (index: number) => void;
  onOpen: (index: number) => void;
}) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {cards.map((c, i) => (
        <Animated.View key={c.film.key} entering={enter(i)} layout={LinearTransition.springify().damping(24).stiffness(220)}>
          <Row card={c} players={players} on={i === selected}
            onPress={() => {
              if (i === selected) { haptics.tap(); onOpen(i); } else { haptics.select(); onSelect(i); }
            }}
            onLongPress={() => { haptics.commit(); onSelect(i); onOpen(i); }} />
        </Animated.View>
      ))}
    </View>
  );
}

const Row = memo(function Row({ card, players, on, onPress, onLongPress }: {
  card: RankedCard;
  players: number;
  on: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { film, rank, tied, fans } = card;
  const hero = rank === 1;
  const t = tier(rank);
  const lit = useSharedValue(on ? 1 : 0);
  useEffect(() => { lit.set(withSpring(on ? 1 : 0, spring.snappy)); }, [on, lit]);
  const rim = useAnimatedStyle(() => ({ opacity: lit.get() }));
  const tone = useAnimatedStyle(() => ({ opacity: t.opacity + (1 - t.opacity) * lit.get() }));

  const everyone = fans.length === players;
  const names = fans.map((f) => f.name).join(', ');
  const tally = everyone ? (players === 2 ? 'Both' : 'Everyone') : `${fans.length} of ${players}`;
  const meta = [film.year, runtime(film.runtimeMinutes), film.wildcard ? 'Wildcard' : null].filter(Boolean).join(' · ');
  const posterH = Math.round(t.poster * 1.5);

  return (
    <PressableScale haptic={null} scale={TILE_PRESS_SCALE} onPress={onPress} onLongPress={onLongPress} delayLongPress={380}
      style={[styles.row, hero && styles.heroRow]}
      accessibilityRole="radio" accessibilityState={{ selected: on }}
      accessibilityLabel={`Number ${rank}${tied ? ', tied' : ''}. ${film.title}. Picked by ${names}.`}
      accessibilityHint={on ? 'Tap for details' : 'Tap to choose'}>
      {/* The warm rim and wash that follow the chosen row. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rim, hero && styles.heroRadius, rim]} />
      <Animated.View style={[styles.rowInner, hero && styles.heroInner, tone]}>
        <Text style={[styles.rank, hero && styles.heroRank, rank > 3 && styles.rankQuiet]}>{tied ? `=${rank}` : rank}</Text>
        <View style={[styles.poster, { width: t.poster, height: posterH }, hero && styles.heroPoster]}>
          {film.poster ? (
            <Image cachePolicy={imageCache} source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={film.key} />
          ) : null}
          <WatchedMark imdbID={film.imdbID} title={film.title} year={film.year} size={hero ? 18 : 14} />
        </View>
        <View style={styles.body}>
          {hero ? <Text style={styles.eyebrow}>{tied ? 'TIED FOR THE TOP' : 'MOST PICKED'}</Text> : null}
          <Text style={hero ? styles.heroTitle : rank === 2 ? type.headline : styles.title} numberOfLines={2}>{film.title}</Text>
          {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
          <View style={styles.fans}>
            <View style={styles.avatars}>
              {fans.slice(0, 4).map((f, k) => (
                <View key={f.name} style={[styles.avatar, hero && styles.avatarHero, { marginLeft: k ? -6 : 0, zIndex: 10 - k }]}>
                  <Text style={[styles.initial, hero && styles.initialHero]}>{f.name.slice(0, 1).toUpperCase()}</Text>
                  {f.love ? <View style={styles.heart}><SymbolView name="heart.fill" size={7} tintColor={colors.love} /></View> : null}
                </View>
              ))}
            </View>
            <Text style={[styles.names, hero && styles.namesHero]} numberOfLines={hero ? 2 : 1}>
              {names}<Text style={styles.tally}>{`  ·  ${tally}`}</Text>
            </Text>
          </View>
        </View>
        {on ? <SymbolView name="info.circle" size={hero ? 20 : 18} tintColor={colors.textSecondary} style={styles.info} /> : null}
      </Animated.View>
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg, gap: space.sm },
  row: { borderRadius: radius.lg, borderCurve: 'continuous' },
  heroRow: { marginBottom: space.sm, shadowColor: colors.warmLight, shadowOpacity: 0.28, shadowRadius: 28, shadowOffset: { width: 0, height: 10 } },
  heroRadius: { borderRadius: 22 },
  rim: {
    borderRadius: radius.lg, borderCurve: 'continuous', borderWidth: 1, borderColor: colors.rim,
    backgroundColor: 'rgba(255,214,150,0.07)',
  },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  heroInner: { padding: space.lg, alignItems: 'flex-start' },
  rank: { width: 26, fontSize: 17, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'], textAlign: 'center' },
  heroRank: { fontSize: 34, lineHeight: 40, fontWeight: '800', color: colors.gold, width: 30, marginTop: 2 },
  rankQuiet: { color: colors.textTertiary, fontWeight: '600' },
  poster: { borderRadius: radius.poster, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surface },
  heroPoster: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.rim },
  body: { flex: 1, gap: 3 },
  eyebrow: { ...type.eyebrow, color: colors.gold, marginBottom: 2 },
  heroTitle: { ...type.title2, marginBottom: 1 },
  title: { ...type.callout, fontWeight: '600' },
  meta: { ...type.footnote },
  fans: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  avatars: { flexDirection: 'row' },
  avatar: {
    width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised,
    borderWidth: 1.5, borderColor: colors.backgroundDeep,
  },
  avatarHero: { width: 26, height: 26, borderRadius: 13 },
  initial: { fontSize: 10, fontWeight: '700', color: colors.text },
  initialHero: { fontSize: 12 },
  heart: { position: 'absolute', right: -3, bottom: -3 },
  names: { ...type.caption, flex: 1, fontWeight: '500', color: colors.textSecondary },
  namesHero: { ...type.footnote, color: colors.textOnArt },
  tally: { color: colors.textTertiary },
  info: { marginLeft: space.xs },
});
