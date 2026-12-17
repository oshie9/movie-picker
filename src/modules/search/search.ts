import { cachedJson, DAY } from '@/design';
import { searchFilms as omdbSearch } from '@/lib/api';
import type { SearchResult } from '@/lib/types';

import { fallbackQueries, matchScore, normalize } from './match';

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
const TMDB_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

/** A result counts as "found it" at this score; below it we also try the looser searches. */
const GOOD_MATCH = 0.82;
/** Results scoring below this are noise from the looser searches and are hidden. */
const MIN_MATCH = 0.5;
const MAX_RESULTS = 15;

type TmdbMovie = {
  id: number;
  title: string;
  original_title?: string;
  release_date?: string;
  poster_path?: string | null;
  popularity?: number;
  vote_count?: number;
  adult?: boolean;
};

type Ranked = { movie: TmdbMovie; score: number };

/** Thrown when the phone can't reach the film database, so pages can say "you're offline" kindly. */
export class OfflineError extends Error {
  constructor() {
    super("You're offline. Check your connection and try again.");
    this.name = 'OfflineError';
  }
}

export const isOfflineError = (e: unknown): e is OfflineError => e instanceof OfflineError;

/** fetch, but a network failure (no signal, airplane mode) becomes an OfflineError. */
async function get(url: string): Promise<Response> {
  try {
    return await fetch(url);
  } catch {
    throw new OfflineError();
  }
}

/** Finished searches, newest last, so typing back over a title shows its results instantly. */
const RECENT_MAX = 60;
const recent = new Map<string, SearchResult[]>();
function remember(q: string, results: SearchResult[]) {
  recent.delete(q);
  recent.set(q, results);
  if (recent.size > RECENT_MAX) recent.delete(recent.keys().next().value!);
}

/** Results for a query this session already searched, or undefined. Synchronous, for instant display. */
export function peekSearch(query: string): SearchResult[] | undefined {
  return recent.get(normalize(query));
}

const imdbIds = new Map<number, string | null>();
const pages = new Map<string, Promise<TmdbMovie[]>>();

function tmdbSearch(query: string): Promise<TmdbMovie[]> {
  const cached = pages.get(query);
  if (cached) return cached;
  const p = (async () => {
    const qs = new URLSearchParams({ api_key: TMDB_KEY!, query, include_adult: 'false', page: '1' });
    const res = await get(`${TMDB_URL}/search/movie?${qs}`);
    if (!res.ok) throw new Error(`Search failed (${res.status})`);
    const data = await res.json();
    return ((data.results ?? []) as TmdbMovie[]).filter((m) => !m.adult);
  })();
  pages.set(query, p);
  p.catch(() => pages.delete(query));
  return p;
}

/** TMDB id to IMDb id never changes, so it is kept on the phone (shared design-kit cache) across launches. */
async function imdbIdFor(tmdbId: number): Promise<string | null> {
  if (imdbIds.has(tmdbId)) return imdbIds.get(tmdbId)!;
  const data = await cachedJson<{ imdb_id?: string | null }>(
    `${TMDB_URL}/movie/${tmdbId}/external_ids?api_key=${TMDB_KEY}`,
    { fresh: 365 * DAY, maxStale: 365 * DAY },
  );
  if (!data) return null; // network failed: don't remember, try again next time
  const id = data.imdb_id || null;
  imdbIds.set(tmdbId, id);
  return id;
}

/** Typo score first; among near-equal matches, films more people have rated come first. */
function rank(query: string, movies: TmdbMovie[]): Ranked[] {
  const seen = new Map<number, Ranked>();
  for (const movie of movies) {
    if (seen.has(movie.id)) continue;
    const score = Math.max(
      matchScore(query, movie.title),
      movie.original_title ? matchScore(query, movie.original_title) : 0,
    );
    seen.set(movie.id, { movie, score });
  }
  const fame = (m: TmdbMovie) => Math.log10(1 + (m.vote_count ?? 0)) / 5; // 0 to ~1
  return [...seen.values()]
    .filter((r) => r.score >= MIN_MATCH)
    .sort((a, b) => b.score + 0.12 * fame(b.movie) - (a.score + 0.12 * fame(a.movie)));
}

/**
 * Forgiving film search. Tolerates a wrong, missing or extra letter, missing or extra spaces,
 * punctuation and accents, and half-typed titles. Results use IMDb ids like the rest of the app.
 */
export async function searchFilms(query: string): Promise<SearchResult[]> {
  const q = normalize(query);
  if (q.length < 2) return [];
  if (!TMDB_KEY) return omdbSearch(query); // no TMDB key: old exact search
  const hit = recent.get(q);
  if (hit) return hit;

  let ranked = rank(q, await tmdbSearch(q));
  if (!ranked.length || ranked[0].score < GOOD_MATCH) {
    const extra = await Promise.all(fallbackQueries(q).map((v) => tmdbSearch(v).catch(() => [])));
    ranked = rank(q, [...ranked.map((r) => r.movie), ...extra.flat()]);
  }

  const top = ranked.slice(0, MAX_RESULTS);
  const ids = await Promise.all(top.map((r) => imdbIdFor(r.movie.id)));
  if (top.length && ids.every((id) => id === null)) throw new OfflineError(); // lookups all failed: signal dropped
  const out: SearchResult[] = [];
  top.forEach(({ movie }, i) => {
    const imdbID = ids[i];
    if (!imdbID || out.some((r) => r.imdbID === imdbID)) return;
    out.push({
      imdbID,
      title: movie.title,
      year: movie.release_date?.slice(0, 4) ?? '',
      poster: movie.poster_path ? `${TMDB_IMG}/w185${movie.poster_path}` : null,
    });
  });
  remember(q, out);
  return out;
}
