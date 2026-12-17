import { useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, space } from '@/design';
import { useLog } from '@/lib/store';

import { FriendsActivityCard } from './friends-card';
import { BANNER_SHARE, Hero, Welcome, type HeroFilm } from './hero';
import { MoodChips } from './mood-chips';
import { matchesMood, type Mood } from './moods';
import { fromFeed, fromLog, launchParty, type PartyFilm } from './party-launch';
import { FeedShelf, LogShelf } from './shelf';
import { useHomeFeed } from './use-home-feed';

/**
 * The Home tab: For You Tonight up top, mood chips that filter everything, then smart rows, each
 * with a one-tap Party button, and Friends' Activity (coming soon) at the bottom.
 */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { entries } = useLog();
  const [mood, setMood] = useState<Mood | null>(null);
  const feed = useHomeFeed(mood);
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
  const firstRow = feed.rows.find((r) => r !== 'watchlist');
  const tonightDeck = (): PartyFilm[] => {
    const lead = feed.hero ? [fromFeed(feed.hero.film)] : [];
    const rest = firstRow ? firstRow.films.map(fromFeed).filter((f) => f.key !== lead[0]?.key) : watchlist.map(fromLog);
    return [...lead, ...rest].slice(0, 20);
  };

  return (
    <Animated.ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}
      contentInsetAdjustmentBehavior="never" scrollEventThrottle={16}>
      {hero ? (
        <Hero film={hero.film} eyebrow="FOR YOU TONIGHT" reason={hero.reason} scrollY={scrollY}
          onParty={() => party('For You Tonight', tonightDeck())} />
      ) : feed.loading ? (
        <View style={[styles.loading, { height: Math.round(height * BANNER_SHARE) + 200, paddingTop: insets.top }]}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <Welcome top={insets.top} />
      )}
      {hero || feed.loading ? <View style={styles.moods}><MoodChips value={mood} onChange={setMood} /></View> : null}
      {feed.rows.map((row) =>
        row === 'watchlist' ? (
          <LogShelf key="watchlist" title="Your Watchlist" films={watchlist}
            onParty={() => party('Your Watchlist', watchlist.slice(0, 30).map(fromLog))} />
        ) : (
          <FeedShelf key={row.id} row={row}
            onParty={(r) => party(r.eyebrow ? `Because you watched ${r.title}` : r.title, r.films.map(fromFeed))} />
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
  loading: { alignItems: 'center', justifyContent: 'center' },
  moods: { marginTop: space.xl },
});
