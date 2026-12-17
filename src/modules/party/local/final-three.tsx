import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, haptics, imageCache } from '@/design';

import type { DeckFilm } from '../swipe-deck';

export type FinalCard = { film: DeckFilm; yes: number; love: number };

const GAP = 14;
/** How much of each tucked-away pass shows. Tighter when there are many. */
const peekFor = (n: number) => (n > 4 ? 54 : 64);

/** A smaller copy of a TMDB image, for the blurred page background. */
const small = (url: string | null | undefined) => (typeof url === 'string' ? url.replace(/\/w\d+\//, '/w300/') : url ?? null);

/**
 * The page wash behind the cards: the selected film's artwork, heavily blurred, so its colour
 * bleeds into the whole screen. Cross-fades when another card is chosen.
 */
export function FinalThreeBackground({ cards, selected }: { cards: FinalCard[]; selected: number }) {
  const [fades] = useState(() => cards.map((_, i) => new Animated.Value(i === selected ? 1 : 0)));
  useEffect(() => {
    Animated.parallel(fades.map((v, i) =>
      Animated.timing(v, { toValue: i === selected ? 1 : 0, duration: 450, useNativeDriver: true }))).start();
  }, [fades, selected]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {cards.map((c, i) => {
        const src = small(c.film.backdrop ?? c.film.poster);
        return src ? (
          <Animated.View key={c.film.key} style={[StyleSheet.absoluteFill, { opacity: fades[i] }]}>
            <Image cachePolicy={imageCache} source={src} style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.3 }] }]} contentFit="cover" blurRadius={40} />
          </Animated.View>
        ) : null;
      })}
      <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.9)']} locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill} />
    </View>
  );
}

/**
 * Every finalist as an Apple Wallet pass, however many there are. The chosen one sits on top at
 * full size; the others tuck in underneath with only their title showing. Tap one to bring it forward.
 * Self-contained: the results page works with a plain list if this file is removed.
 */
export function FinalThree({ cards, players, selected, onSelect }: {
  cards: FinalCard[];
  players: number;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const { width } = useWindowDimensions();
  const cardW = width - 40;
  const cardH = Math.round(cardW * (cards.length > 3 ? 0.56 : 0.62));
  const [ys] = useState(() => cards.map(() => new Animated.Value(900)));
  const [scales] = useState(() => cards.map(() => new Animated.Value(1)));
  const PEEK = peekFor(cards.length);

  // Where each card rests: the chosen one on top, the rest stacked below it in their usual order.
  const slots = (() => {
    const rest = cards.map((_, i) => i).filter((i) => i !== selected);
    const out: number[] = [];
    out[selected] = 0;
    rest.forEach((i, k) => { out[i] = cardH + GAP + k * PEEK; });
    return out;
  })();
  const slotKey = slots.join(',');

  const entered = useRef(false);
  useEffect(() => {
    const targets = slotKey.split(',').map(Number);
    const springs = ys.map((y, i) => Animated.spring(y, {
      toValue: targets[i], useNativeDriver: true, damping: 20, stiffness: 190, mass: 0.9,
    }));
    const bumps = scales.map((s, i) => Animated.sequence([
      Animated.timing(s, { toValue: i === selected ? 1.03 : 0.97, duration: 120, useNativeDriver: true }),
      Animated.spring(s, { toValue: 1, useNativeDriver: true, damping: 12, stiffness: 220 }),
    ]));
    // First time in, the passes deal in one after another; after that they move together.
    const anim = entered.current ? Animated.parallel([...springs, ...bumps]) : Animated.stagger(90, springs);
    entered.current = true;
    anim.start();
    return () => anim.stop();
  }, [slotKey, ys, scales, selected]);

  // Tall enough for the last pass to show in full.
  const height = Math.max(...slots) + cardH + 8;
  // Draw order: each pass further down covers the one above it, leaving that one's title showing.
  const order = cards.map((_, i) => i).sort((a, b) => slots[a] - slots[b]);

  return (
    <View style={{ height, width: cardW, alignSelf: 'center' }}>
      {order.map((i) => {
        const c = cards[i];
        const on = i === selected;
        const said = c.yes === players ? 'Everyone said yes' : `${c.yes} of ${players} said yes`;
        return (
          <Animated.View key={c.film.key} style={[styles.card, { height: cardH, transform: [{ translateY: ys[i] }, { scale: scales[i] }] }]}>
            <Pressable style={StyleSheet.absoluteFill} disabled={on}
              onPress={() => { haptics.select(); onSelect(i); }}
              accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${c.film.title}, ${said}`}>
              {c.film.backdrop || c.film.poster ? (
                <Image cachePolicy={imageCache} source={c.film.backdrop ?? c.film.poster} style={StyleSheet.absoluteFill} contentFit="cover"
                  transition={200} recyclingKey={c.film.key} />
              ) : null}
              <LinearGradient colors={['rgba(0,0,0,0.72)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']}
                locations={[0, 0.38, 0.6, 1]} style={StyleSheet.absoluteFill} />
              <View style={styles.head}>
                <Text style={styles.title} numberOfLines={1}>{c.film.title}</Text>
                {c.love ? (
                  <View style={styles.love}>
                    <SymbolView name="heart.fill" size={12} tintColor="#FF375F" />
                    {c.love > 1 ? <Text style={styles.loveText}>{c.love}</Text> : null}
                  </View>
                ) : null}
              </View>
              <View style={styles.foot}>
                <Text style={styles.said}>{said}</Text>
                <Text style={styles.year}>{[c.film.year, c.film.wildcard ? 'Wildcard' : null].filter(Boolean).join(' · ')}</Text>
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute', left: 0, right: 0, top: 0, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 56, paddingHorizontal: 18 },
  title: { flex: 1, fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: '#fff' },
  love: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  loveText: { fontSize: 13, fontWeight: '600', color: '#fff' },
  foot: { position: 'absolute', left: 18, right: 18, bottom: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  said: { fontSize: 13, fontWeight: '600', color: '#fff' },
  year: { fontSize: 13, color: 'rgba(255,255,255,0.75)' },
});
