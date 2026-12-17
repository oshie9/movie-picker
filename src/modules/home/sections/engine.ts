import type { FeedFilm } from '../use-home-feed';
import { hash } from '../shuffle';

/**
 * The seam between Discover's sections and the recommendation engine.
 *
 * Pick of the Day and Made for You only ever ask this file for films. Today it reads the
 * taste-weighted ranking built in use-home-feed.ts (recommend.ts). Pass 2 (the smarter engine)
 * replaces `tasteRanked` / `choosePickOfTheDay` here and both sections improve with no other change.
 */

/** Today's calendar day on this phone, e.g. "2026-12-17". */
export const dayKey = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** Films ranked for your taste, best first, nothing you've logged. Trending when there is no taste yet. */
export function tasteRanked(feed: { taste: FeedFilm[]; trendingFresh: FeedFilm[] }): FeedFilm[] {
  return feed.taste.length ? feed.taste : feed.trendingFresh;
}

/** One film for the day: one of your top 5, picked by the date so it is steady all day. */
export function choosePickOfTheDay(ranked: FeedFilm[], day = dayKey()): FeedFilm | null {
  const pool = ranked.filter((f) => f.backdrop || f.poster).slice(0, 5);
  return pool.length ? pool[hash(day) % pool.length] : null;
}
