import type { LogEntry } from '@/lib/types';

import type { TmdbFilm } from './tmdb';

/**
 * The Home recommendation algorithm. Pure functions, no network, so it is easy to reason about.
 *
 * In plain words:
 * 1. Every film you have watched gets a "taste weight" from your star rating. 5 stars pulls hard
 *    towards similar films, 3 stars barely counts, and 2 stars or less pushes similar films away.
 *    Favorites and films watched in the last month count a bit more.
 * 2. For your strongest films (the "seeds") we ask TMDB which films people who liked them also liked.
 * 3. Every candidate film collects points from each seed that suggested it: the seed's weight times
 *    how high up that seed's list it appeared. A film suggested by several films you loved wins.
 * 4. Films you have already logged (watched or on your watchlist) are removed.
 */

export type Seed = { entry: LogEntry; weight: number };

export type Recommendation = TmdbFilm & {
  score: number;
  /** The logged film that contributed most to this pick, for "Because you liked …" labels. */
  because: LogEntry;
};

const MONTH = 30 * 24 * 60 * 60 * 1000;

/** How much one watched film says about your taste. Negative means "less like this". */
export function tasteWeight(e: LogEntry, now = Date.now()): number {
  let w = e.rating == null ? 0.5 : e.rating - 2.75; // 5★ 2.25 · 4★ 1.25 · 3★ 0.25 · 2★ -0.75 · ½★ -2.25
  if (e.favorite) w += 1;
  const watchedAt = e.watchedAt ? Date.parse(e.watchedAt) : NaN;
  if (w > 0 && Number.isFinite(watchedAt) && now - watchedAt < MONTH) w *= 1.3;
  return w;
}

/** The films we fetch related titles for: your strongest likes, plus a few clear dislikes. */
export function pickSeeds(entries: LogEntry[], maxLikes = 15, maxDislikes = 3): Seed[] {
  const now = Date.now();
  const watched = entries
    .filter((e) => e.status === 'watched')
    .map((entry) => ({ entry, weight: tasteWeight(entry, now) }));
  const likes = watched
    .filter((s) => s.weight > 0)
    .sort((a, b) => b.weight - a.weight || (b.entry.watchedAt ?? '').localeCompare(a.entry.watchedAt ?? ''))
    .slice(0, maxLikes);
  const dislikes = watched.filter((s) => s.weight < 0).sort((a, b) => a.weight - b.weight).slice(0, maxDislikes);
  return [...likes, ...dislikes];
}

/** Title + year, used to spot films you have logged when we only have a TMDB id for the candidate. */
export const filmKey = (title: string, year: string) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '')}|${year.slice(0, 4)}`;

export function loggedKeys(entries: LogEntry[]) {
  return new Set(entries.map((e) => filmKey(e.title, e.year)));
}

/** Position in a related list to points: 1st = 1, 5th ≈ 0.5, 20th ≈ 0.2. */
const positionScore = (index: number) => 1 / (1 + index / 4);

export function rankRecommendations(
  seeds: Seed[],
  related: Map<string, TmdbFilm[]>, // keyed by the seed's imdbID
  exclude: { tmdbIds: Set<number>; keys: Set<string> },
): Recommendation[] {
  const byId = new Map<number, { film: TmdbFilm; score: number; best: number; because: LogEntry | null }>();
  for (const { entry, weight } of seeds) {
    (related.get(entry.imdbID) ?? []).forEach((film, i) => {
      if (exclude.tmdbIds.has(film.tmdbId) || exclude.keys.has(filmKey(film.title, film.year))) return;
      const points = weight * positionScore(i);
      const row = byId.get(film.tmdbId) ?? { film, score: 0, best: 0, because: null };
      row.score += points;
      if (points > row.best) {
        row.best = points;
        row.because = entry;
      }
      byId.set(film.tmdbId, row);
    });
  }
  return [...byId.values()]
    .filter((r): r is typeof r & { because: LogEntry } => r.score > 0 && r.because !== null)
    // A small nudge for films the wider audience rates well breaks ties between similar scores.
    .map((r) => ({ ...r.film, score: r.score + Math.max(0, r.film.voteAverage - 6) * 0.05, because: r.because }))
    .sort((a, b) => b.score - a.score);
}

/** Which liked films get their own "Because you watched" row: your latest good watch first, then your top rated. */
export function becauseRowSeeds(seeds: Seed[], max = 3): LogEntry[] {
  const liked = seeds.filter((s) => (s.entry.rating ?? 0) >= 3.5 || s.entry.favorite);
  const latest = [...liked].sort((a, b) => (b.entry.watchedAt ?? '').localeCompare(a.entry.watchedAt ?? ''))[0];
  const ordered = latest ? [latest, ...liked.filter((s) => s !== latest)] : liked;
  return ordered.slice(0, max).map((s) => s.entry);
}
