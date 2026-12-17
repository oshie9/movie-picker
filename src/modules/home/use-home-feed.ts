import { useEffect, useMemo, useState } from 'react';

import { useLog } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { eveningKey, readSeen, readTonight, saveTonight, seenPenalty, useHidden } from './memory';
import { matchesMood, type Mood } from './moods';
import { filmKey, pickSeeds, rankRecommendations, tasteWeight, type Recommendation } from './recommend';
import { candidates, GROUP_LIMIT, type Candidate } from './catalog';
import {
  actedIn, creditsOf, directedBy, GENRE_IDS, hasTmdbKey, hiddenGems, newReleases, relatedTo, tmdbIdFor, trendingFilms,
  type Person, type TmdbFilm,
} from './tmdb';
import { hash, rng, weightedShuffle } from './shuffle';

export type FeedFilm = TmdbFilm & {
  because?: LogEntry;
  /** One of the 1-in-8 picks from outside your usual taste. */
  outside?: boolean;
  /** Why it's here, from the recommendation engine ("Because you loved Ex Machina"). */
  reason?: string;
};

export type FeedRow = {
  id: string;
  title: string;
  /** Small line above the title, e.g. "BECAUSE YOU WATCHED". */
  eyebrow?: string;
  films: FeedFilm[];
  /** How to caption each poster. 'reason' uses the engine's short reason ("Same director"). */
  caption: 'because' | 'year' | 'reason';
  /** Still loading: show a skeleton shelf. */
  pending?: boolean;
};

export type Spotlight = { person: Person; role: 'director' | 'actor'; lovedTitles: string[]; films: FeedFilm[] };

/** What Discover shows, in order. Strings mark sections the screen draws itself. */
export type FeedItem = FeedRow | 'watchlist' | 'spotlight' | 'doors';

export type HomeFeed = {
  loading: boolean;
  /** For You Tonight: one big pick, and why. */
  hero: { film: FeedFilm; reason: string } | null;
  /** Taste-ranked films (best first), ignoring mood, nothing logged. Read through sections/engine.ts. */
  taste: FeedFilm[];
  /** Trending films you haven't logged: the fallback before you have any taste. */
  trendingFresh: FeedFilm[];
  /** Rows and sections in display order. */
  rows: FeedItem[];
  /** This week's director or actor. */
  spotlight: Spotlight | null;
  /** Your favourite genres (TMDB ids), for Surprise Me. */
  tasteGenreIds: number[];
  /** Every recommended film on screen, to remember as seen. */
  shownIds: number[];
};

/** Rows shown on Home, kept so the See All page can show the full list without refetching. */
const rowsById = new Map<string, FeedRow>();
export const getFeedRow = (id: string) => rowsById.get(id);
/** Lets a Discover section publish its own row so See All can show it. */
export const registerFeedRow = (row: FeedRow) => { rowsById.set(row.id, row); };
/** A row's full name for Party and See All: "Because you loved X", "Best of the 90s", or the title. */
export const rowName = (row: Pick<FeedRow, 'title' | 'eyebrow' | 'id'>) =>
  row.id.startsWith('because-') ? `Because you loved ${row.title}`
    : row.eyebrow === 'BEST OF THE' ? `Best of the ${row.title}` : row.title;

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
  spotlight: { person: Person; role: 'director' | 'actor'; lovedTitles: string[]; films: TmdbFilm[] } | null;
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

  // Films logged before this open are skipped when rows are drawn. Frozen per open so a quick action
  // (Seen It, Watchlist) never makes the poster you just touched vanish.
  const openKeys = useMemo(() => ({
    watchedKeys: new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year))),
    allKeys: new Set(entries.map((e) => filmKey(e.title, e.year))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [seed]);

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
      // Spotlight: a director or lead actor from your favourites, a new one each week.
      const liked = results.filter((r) => r.tmdbId != null && (weightById.get(r.imdbID) ?? 0) > 0);
      const titleById = new Map(seeds.map((x) => [x.entry.imdbID, x.entry.title]));
      const credits = await Promise.all(liked.map(async (r) => ({ imdbID: r.imdbID, weight: weightById.get(r.imdbID) ?? 0, ...(await creditsOf(r.tmdbId!)) })));
      type Scored = { person: Person; score: number; role: 'director' | 'actor'; titles: string[] };
      const dirScore = new Map<number, Scored>();
      const people = new Map<string, Scored>();
      for (const c of credits) {
        const title = titleById.get(c.imdbID) ?? '';
        for (const p of c.directors) {
          const d = dirScore.get(p.id) ?? { person: p, score: 0, role: 'director' as const, titles: [] };
          d.score += c.weight; d.titles.push(title); dirScore.set(p.id, d);
        }
        for (const [role, list] of [['director', c.directors], ['actor', c.cast.slice(0, 3)]] as const) {
          for (const p of list) {
            const k = `${role}:${p.id}`;
            const x = people.get(k) ?? { person: p, score: 0, role, titles: [] };
            x.score += c.weight; if (!x.titles.includes(title)) x.titles.push(title); people.set(k, x);
          }
        }
      }
      const best = [...dirScore.values()].sort((a, b) => b.score - a.score)[0];
      const director = best ? { person: best.person, films: await directedBy(best.person.id) } : null;
      const ranked = [...people.values()].sort((a, b) => b.score - a.score).slice(0, 8);
      const week = Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000));
      const pickP = ranked.length ? ranked[week % ranked.length] : null;
      const spotlight = pickP
        ? { person: pickP.person, role: pickP.role, lovedTitles: pickP.titles.slice(0, 2),
            films: pickP.role === 'director' ? await directedBy(pickP.person.id) : await actedIn(pickP.person.id) }
        : null;
      if (cancelled) return;
      setFetched({
        key: seedKey,
        related: new Map(results.map((r) => [r.imdbID, r.films])),
        seedTmdbIds: new Set(results.map((r) => r.tmdbId).filter((id): id is number => id != null)),
        director,
        spotlight,
      });
    })();
    return () => { cancelled = true; };
    // seeds is derived from seedKey's entries; refetch only when the seed films change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey]);

  // Draw this open's rows: 8 to 10 from the whole catalog, weighted, a few of each kind at most.
  const drawn = useMemo<Candidate[]>(() => {
    const random = rng(seed ^ 0xd15c0);
    const count = 8 + Math.floor(random() * 3);
    const used: Partial<Record<Candidate['group'], number>> = {};
    const out: Candidate[] = [];
    for (const c of weightedShuffle(candidates(entries, genreKey ? genreKey.split('-').map(Number) : []), (c) => c.weight, random)) {
      if (out.length >= count) break;
      if ((used[c.group] ?? 0) >= GROUP_LIMIT[c.group]) continue;
      used[c.group] = (used[c.group] ?? 0) + 1;
      out.push(c);
    }
    return out;
    // A new draw only on a new seed (open or refresh), or when your log's favourites change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, seedKey, genreKey]);

  // Fetch only the drawn rows that need it (cached, so repeat draws are instant).
  const [extra, setExtra] = useState<Record<string, TmdbFilm[]>>({});
  const drawnKey = drawn.map((c) => c.id).join(',');
  useEffect(() => {
    if (!hasTmdbKey()) return;
    let cancelled = false;
    for (const c of drawn) {
      if (!c.load || extra[c.id]) continue;
      c.load().then((films) => !cancelled && setExtra((prev) => ({ ...prev, [c.id]: films })));
    }
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawnKey]);

  const feed = useMemo<HomeFeed>(() => {
    const ready = fetched?.key === seedKey;
    const now = seed; // the time this set was opened
    const hidden = new Set(hiddenList);
    const { watchedKeys, allKeys } = openKeys;
    const seedTmdbIds = fetched?.seedTmdbIds ?? new Set<number>();
    const fits = (f: TmdbFilm) => !hidden.has(f.tmdbId) && matchesMood(f.genres, mood);
    const fresh = (f: TmdbFilm) => fits(f) && !allKeys.has(filmKey(f.title, f.year)) && !seedTmdbIds.has(f.tmdbId);

    const base: Recommendation[] = ready
      ? rankRecommendations(seeds, fetched.related, { tmdbIds: seedTmdbIds, keys: watchedKeys })
      : [];
    const ranked = base.filter(fits);
    // Mood-free and never logged: what Pick of the Day and Made for You draw from (sections/engine.ts).
    const unlogged = (f: TmdbFilm) => !hidden.has(f.tmdbId) && !allKeys.has(filmKey(f.title, f.year)) && !seedTmdbIds.has(f.tmdbId);
    const tasteFilms = base.filter(unlogged);
    const trendingFresh = (trending ?? []).filter(unlogged);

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

    const rows: FeedItem[] = [];
    const pendingRow = (id: string, title: string, eyebrow?: string) => { rows.push({ id, title, eyebrow, films: [], caption: 'year', pending: true }); };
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

    // Core rows that may be drawn.
    const core: Record<string, () => void> = {
      'hidden-gems': () => {
        if (gems?.key !== genreKey) return pendingRow('hidden-gems', 'Hidden Gems for You');
        const personal = ranked.filter((f) => fresh(f) && f.voteCount < 3000 && f.voteAverage >= 7);
        const ids = new Set(personal.map((f) => f.tmdbId));
        add({ id: 'hidden-gems', title: 'Hidden Gems for You', caption: 'year' },
          [...personal, ...gems.films.filter((f) => fresh(f) && !ids.has(f.tmdbId))]);
      },
      director: () => {
        if (!ready) return pendingRow('director', 'Your Favourite Director');
        if (fetched.director) {
          add({ id: 'director', eyebrow: 'YOUR FAVOURITE DIRECTOR', title: fetched.director.person.name, caption: 'year' },
            fetched.director.films.filter(fresh));
        }
      },
      trending: () => trending
        ? add({ id: 'trending', title: 'Trending This Week', caption: 'year' }, trending.filter(fresh))
        : pendingRow('trending', 'Trending This Week'),
      'new-releases': () => add({ id: 'new-releases', title: 'New Releases', caption: 'year' }, releases.filter(fresh)),
    };
    const drawnRow = (c: Candidate) => {
      if (core[c.id]) return core[c.id]();
      const films = extra[c.id];
      if (!films) return pendingRow(c.id, c.title, c.eyebrow);
      add({ id: c.id, title: c.title, eyebrow: c.eyebrow, caption: 'year' }, films.filter(fresh), { mix: c.group === 'because' });
    };

    // Layout: Top Picks, a drawn row, your Watchlist, a drawn row, Spotlight, two rows, the doors, the rest.
    drawn.forEach((c, i) => {
      if (i === 1) rows.push('watchlist');
      if (i === 2) rows.push('spotlight');
      if (i === 4) rows.push('doors');
      drawnRow(c);
    });
    if (!rows.includes('watchlist')) rows.push('watchlist');
    if (!rows.includes('spotlight')) rows.push('spotlight');
    if (!rows.includes('doors')) rows.push('doors');

    const sp = ready ? fetched.spotlight : null;
    const spotlight: Spotlight | null = sp
      ? { ...sp, films: weightedShuffle(sp.films.filter(fresh), (_, i) => Math.exp(-i / 10), rng(seed ^ 0x5b07)).slice(0, ROW_LENGTH) }
      : null;

    return {
      loading: hasTmdbKey() && (seedKey ? !ready : trending === null),
      hero: pick ? { film: pick, reason } : null,
      taste: tasteFilms,
      trendingFresh,
      rows,
      spotlight: spotlight && spotlight.films.length >= MIN_ROW ? spotlight : null,
      tasteGenreIds: genreKey ? genreKey.split('-').map(Number) : [],
      shownIds: rows.flatMap((r) => (typeof r === 'string' ? [] : r.films.slice(0, 8).map((f) => f.tmdbId))),
    };
  }, [seeds, seedKey, fetched, trending, releases, gems, genreKey, tasteGenres, mood, hiddenList, seen, seed, drawn, extra, openKeys]);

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
