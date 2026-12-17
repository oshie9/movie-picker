import { cachedJson, DAY } from '@/design';

import type { Credit, FilmProfile, RecFilm } from './types';

/**
 * TMDB reads for the engine. TMDB only (no OMDb). Every call goes through the shared cache, trimmed
 * to what the engine needs, so it is small on disk, shared by identical requests in flight, and never
 * stores a failure. At most 6 requests run at once, so Discover's first open stays within sensible limits.
 */
const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
const TMDB_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

export const hasTmdbKey = () => !!TMDB_KEY;

const GENRES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary',
  18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
  9648: 'Mystery', 10749: 'Romance', 878: 'Science Fiction', 10770: 'TV Movie', 53: 'Thriller',
  10752: 'War', 37: 'Western',
};

// A small queue: never more than 6 TMDB requests at once (cache hits pass through quickly).
const MAX_RUNNING = 6;
let running = 0;
const waiting: (() => void)[] = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_RUNNING) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await task();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

function get<T>(path: string, params: Record<string, string>, fresh: number, shape: (raw: unknown) => T): Promise<T | null> {
  if (!TMDB_KEY) return Promise.resolve(null);
  const qs = new URLSearchParams({ ...params, api_key: TMDB_KEY });
  return limited(() => cachedJson<T>(`${TMDB_URL}${path}?${qs}`, { fresh, maxStale: 90 * DAY, shape }));
}

type RawMovie = {
  id: number; title?: string; release_date?: string; poster_path?: string | null; backdrop_path?: string | null;
  genre_ids?: number[]; genres?: { id: number; name: string }[]; overview?: string; vote_average?: number;
  vote_count?: number; adult?: boolean;
};

function toFilm(m: RawMovie): RecFilm {
  const genres = m.genres ? m.genres.map((g) => GENRES[g.id] ?? g.name) : (m.genre_ids ?? []).map((id) => GENRES[id]).filter(Boolean);
  return {
    tmdbId: m.id,
    title: m.title ?? '',
    year: m.release_date?.slice(0, 4) ?? '',
    poster: m.poster_path ? `${TMDB_IMG}/w342${m.poster_path}` : null,
    posterPath: m.poster_path ?? null,
    backdrop: m.backdrop_path ? `${TMDB_IMG}/w1280${m.backdrop_path}` : null,
    genres,
    overview: m.overview ?? '',
    voteAverage: m.vote_average ?? 0,
    voteCount: m.vote_count ?? 0,
  };
}

const listOf = (raw: { results?: RawMovie[] } | undefined) =>
  (raw?.results ?? []).filter((m) => !m.adult && !!m.poster_path).map(toFilm);

type RawProfile = RawMovie & {
  original_language?: string;
  belongs_to_collection?: { id: number } | null;
  credits?: { cast?: { id: number; name: string; order?: number }[]; crew?: { id: number; name: string; job?: string }[] };
  keywords?: { keywords?: Credit[] };
  recommendations?: { results?: RawMovie[] };
  similar?: { results?: RawMovie[] };
};

function shapeProfile(raw: unknown): FilmProfile {
  const m = raw as RawProfile;
  return {
    ...toFilm(m),
    language: m.original_language ?? '',
    collection: m.belongs_to_collection?.id ?? null,
    directors: (m.credits?.crew ?? []).filter((c) => c.job === 'Director').map(({ id, name }) => ({ id, name })),
    cast: (m.credits?.cast ?? []).slice(0, 8).map(({ id, name }) => ({ id, name })),
    keywords: (m.keywords?.keywords ?? []).map(({ id, name }) => ({ id, name })),
    recs: listOf(m.recommendations),
    similar: listOf(m.similar),
  };
}

/** One film's profile: details, director, cast, keywords, and TMDB's related lists. One call, cached 30 days. */
export function profileOf(tmdbId: number): Promise<FilmProfile | null> {
  return get(`/movie/${tmdbId}`, { append_to_response: 'credits,keywords,recommendations,similar' }, 30 * DAY, shapeProfile);
}

/** Films a person directed (for "same director" candidates). Cached 30 days. */
export function directedBy(personId: number): Promise<RecFilm[] | null> {
  return get(`/person/${personId}/movie_credits`, {}, 30 * DAY, (raw) => {
    const crew = (raw as { crew?: (RawMovie & { job?: string })[] }).crew ?? [];
    const seen = new Set<number>();
    return crew
      .filter((m) => m.job === 'Director' && !m.adult && !!m.poster_path && !seen.has(m.id) && !!seen.add(m.id))
      .map(toFilm);
  });
}

/** IMDb id to TMDB id. Cached a year (ids never change). */
export async function tmdbIdOf(imdbID: string): Promise<number | null> {
  const r = await get(`/find/${imdbID}`, { external_source: 'imdb_id' }, 365 * DAY,
    (raw) => ({ id: (raw as { movie_results?: { id: number }[] }).movie_results?.[0]?.id ?? null }));
  return r?.id ?? null;
}
