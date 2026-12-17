import { useEffect, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, haptics, Skeleton, SkeletonText, space } from '@/design';
import { useLog } from '@/lib/store';

import { Doors } from './doors';
import { FriendsActivityCard } from './friends-card';
import { BANNER_SHARE, Hero, Welcome, type HeroFilm } from './hero';
import { clearDeck, markSeen, useDeck } from './memory';
import { MoodChips } from './mood-chips';
import { matchesMood, type Mood } from './moods';
import { fromFeed, fromLog, launchParty, type PartyFilm } from './party-launch';
import { PosterMenuProvider } from './poster-menu';
import { FeedShelf, LogShelf } from './shelf';
import { SpotlightSection } from './spotlight';
import { SurpriseButton } from './surprise';
import { rowName, useHomeFeed, type FeedRow } from './use-home-feed';

/**
 * The Home tab: For You Tonight up top, mood chips that filter everything, then smart rows, each
 * with a one-tap Party button, and Friends' Activity (coming soon) at the bottom.
 */
export function HomeScreen() {
  return <PosterMenuProvider><Discover /></PosterMenuProvider>;
}

function Discover() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { entries } = useLog();
  const [mood, setMood] = useState<Mood | null>(null);
  // A new seed on every open and pull to refresh gives a fresh mix of rows.
  const [seed, setSeed] = useState(() => Date.now());
  const feed = useHomeFeed(mood, seed);
  const deck = useDeck();

  // Remember what this open showed, once rows have loaded, so the next open leans to new films.
  const marked = useRef<number | null>(null);
  useEffect(() => {
    if (feed.loading || marked.current === seed || !feed.shownIds.length) return;
    marked.current = seed;
    markSeen(feed.shownIds);
  }, [feed.loading, feed.shownIds, seed]);

  const refresh = () => { haptics.select(); setSeed(Date.now()); };
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const fits = (e: { genres: string[] }) => matchesMood(e.genres, mood);
  const watched = entries.filter((e) => e.status === 'watched' && fits(e));
  const watchlist = entries.filter((e) => e.status === 'watchlist' && fits(e));

  const party = (title: string, films: PartyFilm[]) => launchParty(title, films);

  // Without recommendations (no TMDB key or still loading), fall back to a film from your own log.
  const fallback = watchlist[0] ?? watched[0];
  const hero: { film: HeroFilm; reason?: string } | null = feed.hero
    ? { film: feed.hero.film, reason: feed.hero.reason }
    : !feed.loading && fallback
      ? { film: fallback, reason: fallback.status === 'watchlist' ? 'Top of your watchlist' : 'Last logged' }
      : null;
  const firstRow = feed.rows.find((r): r is FeedRow => typeof r !== 'string' && !r.pending);
  const tonightDeck = (): PartyFilm[] => {
    const lead = feed.hero ? [fromFeed(feed.hero.film)] : [];
    const rest = firstRow ? firstRow.films.map(fromFeed).filter((f) => f.key !== lead[0]?.key) : watchlist.map(fromLog);
    return [...lead, ...rest].slice(0, 20);
  };

  return (
    <Animated.ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}
      contentInsetAdjustmentBehavior="never" scrollEventThrottle={16}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={colors.text} progressViewOffset={insets.top} />}>
      {hero ? (
        <Hero film={hero.film} eyebrow="FOR YOU TONIGHT" reason={hero.reason} scrollY={scrollY}
          onParty={() => party('For You Tonight', tonightDeck())} />
      ) : feed.loading ? (
        <View style={{ height: Math.round(height * BANNER_SHARE) + 200 }}>
          <Skeleton height={Math.round(height * BANNER_SHARE) + 120} radius={0} />
          <View style={styles.loadingText}><SkeletonText lines={2} lineHeight={16} /></View>
        </View>
      ) : (
        <Welcome top={insets.top} />
      )}
      {hero || feed.loading ? <View style={styles.moods}><MoodChips value={mood} onChange={setMood} /></View> : null}
      {hero ? <View style={styles.surprise}><SurpriseButton tasteIds={feed.tasteGenreIds} /></View> : null}
      {deck.length ? (
        <FeedShelf row={{ id: 'party-deck', title: 'Your Party Deck', films: deck, caption: 'year' }} seeAll={false}
          onParty={(r) => { party('Your Party Deck', r.films.map(fromFeed)); clearDeck(); }} />
      ) : null}
      {feed.rows.map((row) =>
        row === 'watchlist' ? (
          <LogShelf key="watchlist" title="Your Watchlist" films={watchlist}
            onParty={() => party('Your Watchlist', watchlist.slice(0, 30).map(fromLog))} />
        ) : row === 'spotlight' ? (
          feed.spotlight ? <SpotlightSection key="spotlight" spotlight={feed.spotlight}
            onParty={(r) => party(r.title, r.films.map(fromFeed))} /> : null
        ) : row === 'doors' ? (
          <Doors key="doors" />
        ) : (
          <FeedShelf key={row.id} row={row}
            onParty={(r) => party(rowName(r), r.films.map(fromFeed))} />
        ),
      )}
      {feed.rows.includes('watchlist') ? null : <LogShelf title="Your Watchlist" films={watchlist} />}
      <LogShelf title="Recently Watched" films={watched} rated />
      <FriendsActivityCard />
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  loadingText: { paddingHorizontal: space.xl, paddingTop: space.lg, width: '70%' },
  surprise: { marginTop: space.lg, paddingHorizontal: space.xl, alignItems: 'flex-start' },
  moods: { marginTop: space.xl },
});
