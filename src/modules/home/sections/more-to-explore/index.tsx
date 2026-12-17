import { StyleSheet, Text, View } from 'react-native';

import { size, space, type } from '@/design';
import { useLog } from '@/lib/store';

import { clearDeck, useDeck } from '../../memory';
import { matchesMood } from '../../moods';
import { fromFeed, fromLog, launchParty, type PartyFilm } from '../../party-launch';
import { SeedsCard } from '../../seeds-card';
import { FeedShelf, LogShelf } from '../../shelf';
import { SpotlightSection } from '../../spotlight';
import { rowName } from '../../use-home-feed';
import { useDiscover } from '../context';
import { isRowOn } from '../registry';
import { useSectionSwitches } from '../store';

/**
 * More to Explore: everything Discover had before the sections (PR 41 to 85): the Taste Seeds card,
 * your Party Deck, the drawn rows (Because You Loved, theme worlds, decade and country rows, core rows),
 * Spotlight, your Watchlist and Recently Watched. Top Picks is left out while
 * Made for You shows the same films.
 */
export function MoreToExploreSection() {
  const { feed, mood, enabled } = useDiscover();
  const { entries } = useLog();
  const switches = useSectionSwitches();
  const seedsOn = isRowOn('more:taste-seeds', switches);
  const becauseOn = isRowOn('more:because-you-loved', switches);
  const deck = useDeck();
  const fits = (e: { genres: string[] }) => matchesMood(e.genres, mood);
  const watched = entries.filter((e) => e.status === 'watched' && fits(e));
  const watchlist = entries.filter((e) => e.status === 'watchlist' && fits(e));
  const party = (title: string, films: PartyFilm[]) => launchParty(title, films);
  const rows = feed.rows.filter((r) => !(enabled.has('made-for-you') && typeof r !== 'string' && r.id === 'top-picks') && !(!becauseOn && typeof r !== 'string' && r.id.startsWith('because-')));

  return (
    <View style={styles.wrap}>
      <Text style={styles.title} accessibilityRole="header">More to Explore</Text>
      {seedsOn ? <View style={styles.seeds}><SeedsCard /></View> : null}
      {deck.length ? (
        <FeedShelf row={{ id: 'party-deck', title: 'Your Party Deck', films: deck, caption: 'year' }} seeAll={false}
          onParty={(r) => { party('Your Party Deck', r.films.map(fromFeed)); clearDeck(); }} />
      ) : null}
      {rows.map((row) =>
        row === 'watchlist' ? (
          <LogShelf key="watchlist" title="Your Watchlist" films={watchlist}
            onParty={() => party('Your Watchlist', watchlist.slice(0, 30).map(fromLog))} />
        ) : row === 'spotlight' ? (
          feed.spotlight ? <SpotlightSection key="spotlight" spotlight={feed.spotlight}
            onParty={(r) => party(r.title, r.films.map(fromFeed))} /> : null
        ) : row === 'doors' ? (
          null // The decade/country doors are their own switchable section now (off by default).
        ) : (
          <FeedShelf key={row.id} row={row} onParty={(r) => party(rowName(r), r.films.map(fromFeed))} />
        ),
      )}
      {feed.rows.includes('watchlist') ? null : <LogShelf title="Your Watchlist" films={watchlist} />}
      <LogShelf title="Recently Watched" films={watched} rated />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xxl * 1.5 },
  title: { ...type.title1, paddingHorizontal: size.gutter },
  seeds: { marginTop: space.lg, paddingHorizontal: size.gutter },
});
