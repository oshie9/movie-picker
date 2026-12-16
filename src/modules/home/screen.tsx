import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, space } from '@/constants/theme';
import { useLog } from '@/lib/store';

import { HERO_HEIGHT, Hero, Welcome, type HeroFilm } from './hero';
import { FeedShelf, LogShelf } from './shelf';
import { useHomeFeed } from './use-home-feed';

/** The Home tab: a recommended film up top, then rows of picks based on what you have rated. */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { entries } = useLog();
  const feed = useHomeFeed();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const watched = entries.filter((e) => e.status === 'watched');
  const watchlist = entries.filter((e) => e.status === 'watchlist');

  // Without recommendations (no TMDB key or still loading), fall back to a film from your own log.
  const fallback = watchlist[0] ?? watched[0];
  const hero: { film: HeroFilm; eyebrow: string } | null = feed.hero
    ? {
        film: feed.hero,
        eyebrow: feed.hero.because ? `BECAUSE YOU LIKED ${feed.hero.because.title.toUpperCase()}` : 'POPULAR THIS WEEK',
      }
    : !feed.loading && fallback
      ? { film: fallback, eyebrow: fallback.status === 'watchlist' ? 'TOP OF YOUR WATCHLIST' : 'LAST LOGGED' }
      : null;

  // Your watchlist sits after the first "Because you watched" row, like Apple TV's "Up Next".
  const [first, second, ...rest] = feed.rows;

  return (
    <Animated.ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}
      contentInsetAdjustmentBehavior="never" scrollEventThrottle={16}>
      {hero ? (
        <Hero film={hero.film} eyebrow={hero.eyebrow} scrollY={scrollY} />
      ) : feed.loading ? (
        <View style={[styles.loading, { paddingTop: insets.top }]}><ActivityIndicator color={colors.accent} /></View>
      ) : (
        <Welcome top={insets.top} />
      )}
      {first ? <FeedShelf row={first} /> : null}
      {second ? <FeedShelf row={second} /> : null}
      <LogShelf title="Your Watchlist" films={watchlist} />
      {rest.map((row) => <FeedShelf key={row.id} row={row} />)}
      <LogShelf title="Recently Watched" films={watched} rated />
      {feed.trending ? <FeedShelf row={feed.trending} /> : null}
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  loading: { height: HERO_HEIGHT, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, marginBottom: space.sm },
});
