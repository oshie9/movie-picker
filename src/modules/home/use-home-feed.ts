import { useEffect, useMemo, useState } from 'react';

import { useLog } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { eveningKey, readSeen, readTonight, saveTonight, seenPenalty, useHidden } from './memory';
import { matchesMood, type Mood } from './moods';
import { becauseRowSeeds, filmKey, pickSeeds, rankRecommendations, tasteWeight, type Recommendation } from './recommend';
import {
  directedBy, directorsOf, GENRE_IDS, hasTmdbKey, hiddenGems, newReleases, relatedTo, tmdbIdFor, trendingFilms,
  type Person, type TmdbFilm,
} from './tmdb';
import { hash, rng, weightedShuffle } from './shuffle';

export type FeedFilm = TmdbFilm & {
  because?: LogEntry;
  /** One of the 1-in-8 picks from outside your usual taste. */
  outside?: boolean;
};

export type FeedRow = {
  id: string;
  title: string;
  /** Small line above the title, e.g. "BECAUSE YOU WATCHED". */
  eyebrow?: string;
  films: FeedFilm[];
  /** How to caption each poster. */
  caption: 'because' | 'year';
};

export type HomeFeed = {
  loading: boolean;
  /** For You Tonight: one big pick, and why. */
  hero: { film: FeedFilm; reason: string } | null;
  /** Rows in display order. `watchlist` marks where Your Watchlist goes. */
  rows: (FeedRow | 'watchlist')[];
  /** Every recommended film on screen, to remember as seen. */
  shownIds: number[];
};

/** Rows shown on Home, kept so the See All page can show the full list without refetching. */
const rowsById = new Map<string, FeedRow>();
export const getFeedRow = (id: string) => rowsById.get(id);

const ROW_LENGTH = 20;
/** A row needs at least this many films to be worth showing. */
const MIN_ROW = 4;

/** Picks one of the top 3, changing each evening, so the pick stays fresh but steady all night. */
function eveningPick<T>(list: T[]): T | null {
  if (!list.length) return null;
  return list[hash(eveningKey()) % Math.min(3, list.length)];
}

/** Every 8th film in a taste row comes from outside your usual genres. */
const OUTSIDE_EVERY = 8;

/** Your 3 favourite genres (TMDB names), weighted by your ratings. */
function topGenres(entries: LogEntry[]): string[] {
  const score = new Map<string, number>();
  for (const e of entries) {
    if (e.status !== 'watched') continue;
    const w = tasteWeight(e);
    if (w <= 0) continue;
    for (const g of e.genres) {
      const name = g === 'Sci-Fi' ? 'Science Fiction' : g;
      if (GENRE_IDS[name]) score.set(name, (score.get(name) ?? 0) + w);
    }
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
}

type Fetched = {
  key: string;
  related: Map<string, TmdbFilm[]>;
  seedTmdbIds: Set<number>;
  director: { person: Person; films: TmdbFilm[] } | null;
};

/**
 * Builds Discover. `seed` changes on every open and pull to refresh: rows are drawn from a big pool in a
 * weighted random order, so the best matches still lead but you see a new mix each time.
 */
export function useHomeFeed(mood: Mood | null, seed: number): HomeFeed {
  const { entries } = useLog();
  const seeds = useMemo(() => pickSeeds(entries), [entries]);
  const seedKey = seeds.map((s) => s.entry.imdbID).join(',');
  const tasteGenres = useMemo(() => topGenres(entries), [entries]);
  const genreKey = tasteGenres.map((g) => GENRE_IDS[g]).join('-');
  const hiddenList = useHidden();
  // What you've seen recently, read once per open so the rows don't reshuffle under you.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => readSeen(), [seed]);

  const [fetched, setFetched] = useState<Fetched | null>(null);
  const [trending, setTrending] = useState<TmdbFilm[] | null>(null);
  const [releases, setReleases] = useState<TmdbFilm[]>([]);
  const [gems, setGems] = useState<{ key: string; films: TmdbFilm[] } | null>(null);

  useEffect(() => {
    if (!hasTmdbKey()) return;
    let cancelled = false;
    trendingFilms().then((films) => !cancelled && setTrending(films));
    newReleases().then((films) => !cancelled && setReleases(films));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!hasTmdbKey() || !genreKey) return;
    let cancelled = false;
    hiddenGems(genreKey.split('-').map(Number)).then((films) => !cancelled && setGems({ key: genreKey, films }));
    return () => { cancelled = true; };
  }, [genreKey]);

  useEffect(() => {
    if (!hasTmdbKey()) return;
    let cancelled = false;
    const weightById = new Map(seeds.map((s) => [s.entry.imdbID, s.weight]));
    const ids = seedKey ? seedKey.split(',') : [];
    (async () => {
      const results = await Promise.all(ids.map(async (imdbID) => {
        const tmdbId = await tmdbIdFor(imdbID);
        return { imdbID, tmdbId, films: tmdbId ? await relatedTo(tmdbId) : [] };
      }));
      // Favourite director: whoever directed the most of the films you rated highest.
      const liked = results.filter((r) => r.tmdbId != null && (weightById.get(r.imdbID) ?? 0) > 0);
      const credits = await Promise.all(liked.map(async (r) => ({ weight: weightById.get(r.imdbID) ?? 0, people: await directorsOf(r.tmdbId!) })));
      const score = new Map<number, { person: Person; score: number }>();
      for (const { weight, people } of credits) {
        for (const p of people) score.set(p.id, { person: p, score: (score.get(p.id)?.score ?? 0) + weight });
      }
      const best = [...score.values()].sort((a, b) => b.score - a.score)[0];
      const director = best ? { person: best.person, films: await directedBy(best.person.id) } : null;
      if (cancelled) return;
      setFetched({
        key: seedKey,
        related: new Map(results.map((r) => [r.imdbID, r.films])),
        seedTmdbIds: new Set(results.map((r) => r.tmdbId).filter((id): id is number => id != null)),
        director,
      });
    })();
    return () => { cancelled = true; };
    // seeds is derived from seedKey's entries; refetch only when the seed films change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey]);

  const feed = useMemo<HomeFeed>(() => {
    const ready = fetched?.key === seedKey;
    const now = seed; // the time this set was opened
    const hidden = new Set(hiddenList);
    const watchedKeys = new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year)));
    const allKeys = new Set(entries.map((e) => filmKey(e.title, e.year)));
    const seedTmdbIds = fetched?.seedTmdbIds ?? new Set<number>();
    const fits = (f: TmdbFilm) => !hidden.has(f.tmdbId) && matchesMood(f.genres, mood);
    const fresh = (f: TmdbFilm) => fits(f) && !allKeys.has(filmKey(f.title, f.year)) && !seedTmdbIds.has(f.tmdbId);

    const ranked: Recommendation[] = ready
      ? rankRecommendations(seeds, fetched.related, { tmdbIds: seedTmdbIds, keys: watchedKeys }).filter(fits)
      : [];

    // For You Tonight: fixed for the evening. Only a mood or "Not for Me" can swap it.
    const stored = readTonight();
    let pick: FeedFilm | null = null;
    let reason = '';
    if (stored && stored.evening === eveningKey() && fits(stored.film) && !watchedKeys.has(filmKey(stored.film.title, stored.film.year))) {
      pick = stored.film;
      reason = stored.reason;
    } else {
      pick = eveningPick<FeedFilm>(ranked.length ? ranked : (trending ?? []).filter((f) => fits(f) && !watchedKeys.has(filmKey(f.title, f.year))));
      const because = pick?.because;
      reason = because ? `Because you ${(because.rating ?? 0) >= 4.5 || because.favorite ? 'loved' : 'liked'} ${because.title}` : 'Trending this week';
    }

    // Films from outside your taste: well-rated, sharing none of your favourite genres.
    const taste = new Set(tasteGenres);
    const outsidePool = weightedShuffle(
      [...(trending ?? []), ...releases, ...(gems?.films ?? [])].filter((f) => fresh(f) && f.voteAverage >= 6.8 && !f.genres.some((g) => taste.has(g))),
      () => 1, rng(seed ^ 0x5eed),
    );
    let outsideAt = 0;

    const rows: (FeedRow | 'watchlist')[] = [];
    const used = new Set<number>(pick ? [pick.tmdbId] : []);
    const add = (row: Omit<FeedRow, 'films'>, films: FeedFilm[], opts: { dedupe?: boolean; mix?: boolean } = {}) => {
      // Best matches weigh most, recently shown films a quarter as much; a new seed gives a new order.
      const pool = films.filter((f) => !used.has(f.tmdbId) || !opts.dedupe);
      const order = weightedShuffle(pool, (f, i) => seenPenalty(seen, f.tmdbId, now) * Math.exp(-i / 12), rng(seed ^ hash(row.id)));
      const list: FeedFilm[] = [];
      const inRow = new Set<number>();
      for (const f of order) {
        if (list.length >= ROW_LENGTH) break;
        if (opts.mix && list.length % OUTSIDE_EVERY === OUTSIDE_EVERY - 1) {
          while (outsideAt < outsidePool.length) {
            const o = outsidePool[outsideAt++];
            if (!used.has(o.tmdbId) && !inRow.has(o.tmdbId)) { list.push({ ...o, outside: true }); inRow.add(o.tmdbId); break; }
          }
        }
        if (inRow.has(f.tmdbId) || list.length >= ROW_LENGTH) continue;
        list.push(f);
        inRow.add(f.tmdbId);
      }
      if (list.length < MIN_ROW) return;
      if (opts.dedupe) list.forEach((f) => used.add(f.tmdbId));
      const full = { ...row, films: list };
      rowsById.set(full.id, full);
      rows.push(full);
    };

    add({ id: 'top-picks', title: 'Top Picks for You', caption: 'because' }, ranked.filter(fresh), { dedupe: true, mix: true });

    const becauseSeeds = ready ? becauseRowSeeds(seeds) : [];
    const becauseRow = (entry: LogEntry) =>
      add({ id: `because-${entry.imdbID}`, eyebrow: 'BECAUSE YOU WATCHED', title: entry.title, caption: 'year' },
        (fetched?.related.get(entry.imdbID) ?? []).filter(fresh), { mix: true });
    if (becauseSeeds[0]) becauseRow(becauseSeeds[0]);

    rows.push('watchlist');

    if (gems?.key === genreKey) {
      // Personal picks that few people know first, then gems in your favourite genres.
      const personal = ranked.filter((f) => fresh(f) && f.voteCount < 3000 && f.voteAverage >= 7);
      const ids = new Set(personal.map((f) => f.tmdbId));
      add({ id: 'hidden-gems', title: 'Hidden Gems for You', caption: 'year' },
        [...personal, ...gems.films.filter((f) => fresh(f) && !ids.has(f.tmdbId))]);
    }
    if (ready && fetched.director) {
      add({ id: 'director', eyebrow: 'YOUR FAVOURITE DIRECTOR', title: fetched.director.person.name, caption: 'year' },
        fetched.director.films.filter(fresh));
    }
    if (trending) add({ id: 'trending', title: 'Trending This Week', caption: 'year' }, trending.filter(fresh));
    add({ id: 'new-releases', title: 'New Releases', caption: 'year' }, releases.filter(fresh));
    for (const entry of becauseSeeds.slice(1)) becauseRow(entry);

    return {
      loading: hasTmdbKey() && (seedKey ? !ready : trending === null),
      hero: pick ? { film: pick, reason } : null,
      rows,
      shownIds: rows.flatMap((r) => (r === 'watchlist' ? [] : r.films.slice(0, 8).map((f) => f.tmdbId))),
    };
  }, [entries, seeds, seedKey, fetched, trending, releases, gems, genreKey, tasteGenres, mood, hiddenList, seen, seed]);

  // Remember tonight's pick once it is a real recommendation (not while a mood filters it).
  const heroId = feed.hero?.film.tmdbId;
  useEffect(() => {
    if (!feed.hero || mood || feed.loading) return;
    const stored = readTonight();
    if (stored?.evening === eveningKey() && stored.film.tmdbId === heroId) return;
    saveTonight(feed.hero.film, feed.hero.reason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroId, mood, feed.loading]);

  return feed;
}
