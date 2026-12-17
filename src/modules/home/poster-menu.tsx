import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { createContext, Fragment, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, withTiming } from 'react-native-reanimated';

import { colors, easeOut, GlassSurface, haptics, radius, shadow, space, type } from '@/design';
import { getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';
import { openAddToList, useListsEnabled } from '@/modules/lists';

import { addToDeck, hideFilm, removeFromDeck, useDeck } from './memory';
import { imdbIdFor } from './tmdb';
import type { FeedFilm } from './use-home-feed';

/** Smooth lift with no overshoot, like an iOS context menu: grows from 94% while fading in. */
const lift = (delay: number) => () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.94 }, { translateY: 8 }] },
    animations: {
      opacity: withTiming(1, { duration: 200 }),
      transform: [
        { scale: withTiming(1, { duration: 280 + delay, easing: easeOut }) },
        { translateY: withTiming(0, { duration: 280 + delay, easing: easeOut }) },
      ],
    },
  };
};
const liftPoster = lift(0);
const liftMenu = lift(40);

type Ctx = { open: (film: FeedFilm) => void };
const MenuContext = createContext<Ctx | null>(null);

/** Long-press handler for a recommended poster, or undefined outside a PosterMenuProvider. */
export const usePosterMenu = () => useContext(MenuContext);

/**
 * Hold a poster on Discover: the poster lifts out over a blurred page with an iOS-style menu under it.
 * Add to Watchlist, Mark as Watched, Rate, Add to Party Deck, Not for Me.
 */
export function PosterMenuProvider({ children }: { children: ReactNode }) {
  const [film, setFilm] = useState<FeedFilm | null>(null);
  const open = useCallback((f: FeedFilm) => { haptics.tap(); setFilm(f); }, []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <MenuContext.Provider value={value}>
      {children}
      <Modal visible={!!film} transparent animationType="none" onRequestClose={() => setFilm(null)} statusBarTranslucent>
        {film ? <Menu film={film} close={() => setFilm(null)} /> : null}
      </Modal>
    </MenuContext.Provider>
  );
}

type Action = { label: string; icon: SFSymbol; onPress: () => void; destructive?: boolean; on?: boolean };

function Menu({ film, close }: { film: FeedFilm; close: () => void }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { entries, update, remove } = useLog();
  const deck = useDeck();
  const listsOn = useListsEnabled();
  const key = `${film.title.toLowerCase()}|${film.year}`;
  const entry = entries.find((e) => `${e.title.toLowerCase()}|${e.year.slice(0, 4)}` === key);
  const inDeck = deck.some((d) => d.tmdbId === film.tmdbId);

  /** Logging needs the full IMDb record; fetched only when an action needs it. */
  const withDetails = async (run: (details: Awaited<ReturnType<typeof getFilm>>) => void) => {
    const id = await imdbIdFor(film.tmdbId);
    const details = id ? await getFilm(id).catch(() => null) : null;
    if (details) run(details);
  };
  const act = (fn: () => void) => () => { close(); fn(); };

  const actions: Action[] = [
    entry?.status === 'watchlist'
      ? { label: 'On Your Watchlist', icon: 'checkmark', on: true, onPress: act(() => { haptics.press(); remove(entry.imdbID); }) }
      : { label: 'Add to Watchlist', icon: 'plus', onPress: act(() => { haptics.success(); if (!entry) withDetails((d) => update(d, { status: 'watchlist', rating: null })); }) },
    entry?.status === 'watched'
      ? { label: 'Watched', icon: 'checkmark.circle.fill', on: true, onPress: act(() => {}) }
      : { label: 'Mark as Watched', icon: 'eye', onPress: act(() => { haptics.success(); withDetails((d) => update(d, { status: 'watched' })); }) },
    { label: 'Rate', icon: 'star', onPress: act(async () => {
      const id = await imdbIdFor(film.tmdbId);
      if (id) router.push({ pathname: '/film/[id]', params: { id } });
    }) },
    ...(listsOn ? [{ label: 'Add to List', icon: 'text.badge.plus', onPress: act(async () => {
      // Lists open films by IMDb id; the sheet slides up once this menu has faded away.
      const id = entry?.imdbID ?? (await imdbIdFor(film.tmdbId));
      setTimeout(() => openAddToList([{
        imdbID: id, tmdbId: film.tmdbId, title: film.title, year: film.year, poster: film.poster, backdrop: film.backdrop, genres: film.genres,
      }]), 320);
    }) } satisfies Action] : []),
    inDeck
      ? { label: 'In Party Deck', icon: 'person.3.fill', on: true, onPress: act(() => { haptics.press(); removeFromDeck(film.tmdbId); }) }
      : { label: 'Add to Party Deck', icon: 'person.3', onPress: act(() => { haptics.success(); addToDeck(film); }) },
    { label: 'Not for Me', icon: 'hand.thumbsdown', destructive: true, onPress: act(() => { haptics.warning(); hideFilm(film.tmdbId); }) },
  ];

  const posterW = Math.min(width * 0.52, 220);
  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(160)} style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close menu">
        <BlurView intensity={45} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
      </Pressable>
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View entering={liftPoster} style={[styles.preview, { width: posterW }, shadow.card]}>
          {film.poster ? <Image source={film.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        </Animated.View>
        <Text style={styles.title} numberOfLines={1}>{film.title}</Text>
        <Text style={type.footnote}>{[film.year, film.genres[0]].filter(Boolean).join(' · ')}</Text>
        <Animated.View entering={liftMenu} style={styles.menuWrap}>
          <GlassSurface style={styles.menu} intensity={60}>
            {actions.map((a, i) => (
              <Fragment key={a.label}>
                {i > 0 ? <View style={[styles.sep, a.destructive && styles.sepThick]} /> : null}
                <Pressable onPress={a.onPress} style={({ pressed }) => [styles.item, pressed && styles.itemPressed]} accessibilityRole="button">
                  <Text style={[type.body, a.destructive && { color: colors.danger }]}>{a.label}</Text>
                  <SymbolView name={a.icon} size={18} tintColor={a.destructive ? colors.danger : a.on ? colors.accent : colors.text} />
                </Pressable>
              </Fragment>
            ))}
          </GlassSurface>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  preview: { aspectRatio: 2 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  title: { ...type.headline, marginTop: space.md },
  menuWrap: { marginTop: space.lg, width: 250 },
  menu: { borderRadius: 14 },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, height: 46 },
  itemPressed: { backgroundColor: 'rgba(255,255,255,0.08)' },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.separator },
  sepThick: { height: 6, backgroundColor: 'rgba(0,0,0,0.25)' },
});
