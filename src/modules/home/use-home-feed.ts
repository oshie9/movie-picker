import { useEffect, useMemo, useState } from 'react';

import { useLog } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { matchesMood, type Mood } from './moods';
import { becauseRowSeeds, filmKey, pickSeeds, rankRecommendations, tasteWeight, type Recommendation } from './recommend';
import {
  directedBy, directorsOf, GENRE_IDS, hasTmdbKey, hiddenGems, newReleases, relatedTo, tmdbIdFor, trendingFilms,
  type Person, type TmdbFilm,
} from './tmdb';

export type FeedFilm = TmdbFilm & { because?: LogEntry };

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
};

/** Rows shown on Home, kept so the See All page can show the full list without refetching. */
const rowsById = new Map<string, FeedRow>();
export const getFeedRow = (id: string) => rowsById.get(id);

const ROW_LENGTH = 20;
/** A row needs at least this many films to be worth showing. */
const MIN_ROW = 4;

/** Picks one of the top 3, changing once a day, so the pick stays fresh but steady through the evening. */
function dailyPick<T>(list: T[]): T | null {
  if (!list.length) return null;
  const day = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  return list[day % Math.min(3, list.length)];
}

/** Your 3 favourite genres, weighted by your ratings. Used for Hidden Gems. */
function topGenres(entries: LogEntry[]): number[] {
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
  return [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => GENRE_IDS[name]);
}

type Fetched = {
  key: string;
  related: Map<string, TmdbFilm[]>;
  seedTmdbIds: Set<number>;
  director: { person: Person; films: TmdbFilm[] } | null;
};

export function useHomeFeed(mood: Mood | null): HomeFeed {
  const { entries } = useLog();
  const seeds = useMemo(() => pickSeeds(entries), [entries]);
  const seedKey = seeds.map((s) => s.entry.imdbID).join(',');
  const genreKey = useMemo(() => topGenres(entries).join('-'), [entries]);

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

  return useMemo<HomeFeed>(() => {
    const ready = fetched?.key === seedKey;
    const watchedKeys = new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year)));
    const allKeys = new Set(entries.map((e) => filmKey(e.title, e.year)));
    const seedTmdbIds = fetched?.seedTmdbIds ?? new Set<number>();
    const fits = (f: TmdbFilm) => matchesMood(f.genres, mood);
    const fresh = (f: TmdbFilm) => fits(f) && !allKeys.has(filmKey(f.title, f.year)) && !seedTmdbIds.has(f.tmdbId);

    const ranked: Recommendation[] = ready
      ? rankRecommendations(seeds, fetched.related, { tmdbIds: seedTmdbIds, keys: watchedKeys }).filter(fits)
      : [];

    const rows: (FeedRow | 'watchlist')[] = [];
    const used = new Set<number>();
    const add = (row: Omit<FeedRow, 'films'>, films: FeedFilm[], dedupe = false) => {
      const list = (dedupe ? films.filter((f) => !used.has(f.tmdbId)) : films).slice(0, ROW_LENGTH);
      if (list.length < MIN_ROW) return;
      if (dedupe) list.forEach((f) => used.add(f.tmdbId));
      const full = { ...row, films: list };
      rowsById.set(full.id, full);
      rows.push(full);
    };

    // For You Tonight comes from your top picks; it may be on your watchlist, but never something you've watched.
    const pick = dailyPick<FeedFilm>(ranked.length ? ranked : (trending ?? []).filter((f) => fits(f) && !watchedKeys.has(filmKey(f.title, f.year))));
    const because = pick?.because;
    const reason = because
      ? `Because you ${(because.rating ?? 0) >= 4.5 || because.favorite ? 'loved' : 'liked'} ${because.title}`
      : 'Trending this week';
    if (pick) used.add(pick.tmdbId);

    const topPicks = ranked.filter(fresh);
    add({ id: 'top-picks', title: 'Top Picks for You', caption: 'because' }, topPicks, true);

    const becauseSeeds = ready ? becauseRowSeeds(seeds) : [];
    const becauseRow = (entry: LogEntry) =>
      add({ id: `because-${entry.imdbID}`, eyebrow: 'BECAUSE YOU WATCHED', title: entry.title, caption: 'year' },
        (fetched?.related.get(entry.imdbID) ?? []).filter(fresh));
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
    };
  }, [entries, seeds, seedKey, fetched, trending, releases, gems, genreKey, mood]);
}
