import Storage from 'expo-sqlite/kv-store';

import { cachedJson } from '@/design';

/**
 * Small TMDB client for the Home module. Reads the same EXPO_PUBLIC_TMDB_KEY as the rest of the app.
 * Everything it saves on the device uses keys starting `home:`.
 */
const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
const TMDB_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

const DAY = 24 * 60 * 60 * 1000;

export type TmdbFilm = {
  tmdbId: number;
  title: string;
  year: string;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  overview: string;
  voteAverage: number;
  voteCount: number;
};

/** TMDB's movie genre ids. They have not changed in years, so they are listed here instead of fetched. */
const GENRES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary',
  18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
  9648: 'Mystery', 10749: 'Romance', 878: 'Science Fiction', 10770: 'TV Movie', 53: 'Thriller',
  10752: 'War', 37: 'Western',
};

export const hasTmdbKey = () => !!TMDB_KEY;

async function get<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  if (!TMDB_KEY) return null;
  try {
    const qs = new URLSearchParams({ api_key: TMDB_KEY, ...params });
    const res = await fetch(`${TMDB_URL}${path}?${qs}`);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Parsed copies of what is on disk, so each key is read and parsed at most once per app run. */
const mem = new Map<string, { at: number; value: unknown } | null>();

function readCache<T>(key: string, maxAge: number): T | undefined {
  let entry = mem.get(key);
  if (entry === undefined) {
    try {
      const raw = Storage.getItemSync(key);
      entry = raw ? (JSON.parse(raw) as { at: number; value: unknown }) : null;
    } catch {
      entry = null;
    }
    mem.set(key, entry);
  }
  return entry && Date.now() - entry.at < maxAge ? (entry.value as T) : undefined;
}

function writeCache(key: string, value: unknown) {
  const entry = { at: Date.now(), value };
  mem.set(key, entry);
  // Written in the background so the UI thread never waits on storage.
  Storage.setItem(key, JSON.stringify(entry)).catch(() => {});
}

/** TMDB GET through the shared stale-while-revalidate cache. */
function cachedGet<T>(path: string, params: Record<string, string>, fresh: number): Promise<T | null> {
  if (!TMDB_KEY) return Promise.resolve(null);
  const qs = new URLSearchParams({ ...params, api_key: TMDB_KEY });
  return cachedJson<T>(`${TMDB_URL}${path}?${qs}`, { fresh });
}

type RawMovie = {
  id: number;
  title?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genre_ids?: number[];
  overview?: string;
  vote_average?: number;
  vote_count?: number;
  adult?: boolean;
};

function toFilm(m: RawMovie): TmdbFilm {
  return {
    tmdbId: m.id,
    title: m.title ?? '',
    year: m.release_date?.slice(0, 4) ?? '',
    poster: m.poster_path ? `${TMDB_IMG}/w342${m.poster_path}` : null,
    backdrop: m.backdrop_path ? `${TMDB_IMG}/w1280${m.backdrop_path}` : null,
    genres: (m.genre_ids ?? []).map((id) => GENRES[id]).filter(Boolean),
    overview: m.overview ?? '',
    voteAverage: m.vote_average ?? 0,
    voteCount: m.vote_count ?? 0,
  };
}

/** Drops adult titles, films without a poster, and obscure titles too few people have rated. */
const usable = (m: RawMovie) => !m.adult && !!m.poster_path && (m.vote_count ?? 0) >= 25;

/** IMDb id to TMDB id. Saved forever once found. */
export async function tmdbIdFor(imdbID: string): Promise<number | null> {
  const key = `home:tmdb-id:${imdbID}`;
  const cached = readCache<number | null>(key, Infinity);
  if (cached !== undefined) return cached;
  const data = await get<{ movie_results?: RawMovie[] }>(`/find/${imdbID}`, { external_source: 'imdb_id' });
  if (!data) return null; // network error: try again next time
  const id = data.movie_results?.[0]?.id ?? null;
  writeCache(key, id);
  return id;
}

/** TMDB id to IMDb id, needed to open a film's page. Saved forever once found. */
export async function imdbIdFor(tmdbId: number): Promise<string | null> {
  const key = `home:imdb-id:${tmdbId}`;
  const cached = readCache<string | null>(key, Infinity);
  if (cached !== undefined) return cached;
  const data = await get<{ imdb_id?: string | null }>(`/movie/${tmdbId}/external_ids`);
  if (!data) return null;
  const id = data.imdb_id || null;
  writeCache(key, id);
  return id;
}

/**
 * Films related to one film, best match first. Uses TMDB's "recommendations" (what people who liked
 * this film also liked, two pages for a bigger pool) and tops up with "similar" when that is short.
 * Saved for 3 days.
 */
export async function relatedTo(tmdbId: number): Promise<TmdbFilm[]> {
  const key = `home:related:v2:${tmdbId}`;
  const cached = readCache<TmdbFilm[]>(key, 3 * DAY);
  if (cached) return cached;
  const pages = await Promise.all([1, 2].map((page) =>
    get<{ results?: RawMovie[] }>(`/movie/${tmdbId}/recommendations`, { page: String(page) })));
  if (!pages[0]) return [];
  const seen = new Set<number>();
  let raw = pages.flatMap((p) => p?.results ?? []).filter((m) => usable(m) && !seen.has(m.id) && !!seen.add(m.id));
  if (raw.length < 20) {
    const similar = await get<{ results?: RawMovie[] }>(`/movie/${tmdbId}/similar`);
    raw = raw.concat((similar?.results ?? []).filter((m) => usable(m) && !seen.has(m.id)));
  }
  const films = raw.filter((m) => m.id !== tmdbId).map(toFilm);
  writeCache(key, films);
  return films;
}

/** This week's most talked-about films, for people who have not rated anything yet. Saved for 1 day. */
export async function trendingFilms(): Promise<TmdbFilm[]> {
  const key = 'home:trending:v2';
  const cached = readCache<TmdbFilm[]>(key, DAY);
  if (cached) return cached;
  const pages = await Promise.all([1, 2].map((page) => get<{ results?: RawMovie[] }>('/trending/movie/week', { page: String(page) })));
  if (!pages[0]) return [];
  const films = pages.flatMap((p) => p?.results ?? []).filter(usable).map(toFilm);
  writeCache(key, films);
  return films;
}

export type TitleLogo = { uri: string; aspectRatio: number };

/**
 * The film's official title artwork (the logo Apple TV shows instead of plain text), if TMDB has one.
 * Prefers English, then language-free logos, then the best voted. Saved for 7 days.
 */
export async function titleLogo(tmdbId: number): Promise<TitleLogo | null> {
  const key = `home:logo:v1:${tmdbId}`;
  const cached = readCache<TitleLogo | null>(key, 7 * DAY);
  if (cached !== undefined) return cached;
  type RawLogo = { file_path: string; aspect_ratio: number; iso_639_1: string | null; vote_average: number };
  const data = await get<{ logos?: RawLogo[] }>(`/movie/${tmdbId}/images`, { include_image_language: 'en,null' });
  if (!data) return null;
  const rank = (l: RawLogo) => (l.iso_639_1 === 'en' ? 2 : l.iso_639_1 == null ? 1 : 0);
  const best = (data.logos ?? [])
    .filter((l) => l.aspect_ratio > 0 && !l.file_path.endsWith('.svg'))
    .sort((a, b) => rank(b) - rank(a) || b.vote_average - a.vote_average)[0];
  const logo = best ? { uri: `${TMDB_IMG}/w500${best.file_path}`, aspectRatio: best.aspect_ratio } : null;
  writeCache(key, logo);
  return logo;
}

export type Person = { id: number; name: string; photo?: string | null };

/** A film's directors and top-billed cast. Saved for 30 days. */
export async function creditsOf(tmdbId: number): Promise<{ directors: Person[]; cast: Person[] }> {
  const key = `home:credits:v1:${tmdbId}`;
  const cached = readCache<{ directors: Person[]; cast: Person[] }>(key, 30 * DAY);
  if (cached) return cached;
  type P = { id: number; name: string; job?: string; profile_path?: string | null };
  const data = await get<{ crew?: P[]; cast?: P[] }>(`/movie/${tmdbId}/credits`);
  if (!data) return { directors: [], cast: [] };
  const person = (c: P): Person => ({ id: c.id, name: c.name, photo: c.profile_path ? `${TMDB_IMG}/w185${c.profile_path}` : null });
  const credits = {
    directors: (data.crew ?? []).filter((c) => c.job === 'Director').map(person),
    cast: (data.cast ?? []).slice(0, 4).map(person),
  };
  writeCache(key, credits);
  return credits;
}

/** A film's directors. */
export async function directorsOf(tmdbId: number): Promise<Person[]> {
  return (await creditsOf(tmdbId)).directors;
}

/** Films a person acted in, most popular first (cached 7 days). */
export async function actedIn(personId: number): Promise<TmdbFilm[]> {
  const data = await cachedGet<{ cast?: (RawMovie & { popularity?: number; order?: number })[] }>(`/person/${personId}/movie_credits`, {}, 7 * DAY);
  const seen = new Set<number>();
  return (data?.cast ?? [])
    .filter((m) => usable(m) && (m.order ?? 99) < 8 && !seen.has(m.id) && !!seen.add(m.id))
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .map(toFilm);
}

/**
 * TMDB discover, through the shared cache (fresh 7 days). Fetches `pages` pages and merges them,
 * so Discover has a big pool to shuffle from.
 */
export async function discoverFilms(params: Record<string, string>, pages = [1, 2]): Promise<TmdbFilm[]> {
  const results = await Promise.all(pages.map((page) =>
    cachedGet<{ results?: RawMovie[] }>('/discover/movie', { include_adult: 'false', ...params, page: String(page) }, 7 * DAY)));
  const seen = new Set<number>();
  return results.flatMap((r) => r?.results ?? []).filter((m) => usable(m) && !seen.has(m.id) && !!seen.add(m.id)).map(toFilm);
}

/** TMDB keyword ids for keyword names (exact match), cached for 90 days. */
export async function keywordIds(names: string[]): Promise<number[]> {
  const ids = await Promise.all(names.map(async (name) => {
    const data = await cachedGet<{ results?: { id: number; name: string }[] }>('/search/keyword', { query: name }, 90 * DAY);
    const list = data?.results ?? [];
    return (list.find((k) => k.name.toLowerCase() === name.toLowerCase()) ?? list[0])?.id ?? null;
  }));
  return ids.filter((id): id is number => id != null);
}

/** Films a person directed, most popular first. Saved for 7 days. */
export async function directedBy(personId: number): Promise<TmdbFilm[]> {
  const key = `home:directed:v1:${personId}`;
  const cached = readCache<TmdbFilm[]>(key, 7 * DAY);
  if (cached) return cached;
  const data = await get<{ crew?: (RawMovie & { job?: string; popularity?: number })[] }>(`/person/${personId}/movie_credits`);
  if (!data) return [];
  const seen = new Set<number>();
  const films = (data.crew ?? [])
    .filter((m) => m.job === 'Director' && usable(m) && !seen.has(m.id) && seen.add(m.id))
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .map(toFilm);
  writeCache(key, films);
  return films;
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Films released in the last 3 months that people are watching. Saved for 1 day. */
export async function newReleases(): Promise<TmdbFilm[]> {
  const key = 'home:new-releases:v2';
  const cached = readCache<TmdbFilm[]>(key, DAY);
  if (cached) return cached;
  const now = new Date();
  const pages = await Promise.all([1, 2].map((page) => get<{ results?: RawMovie[] }>('/discover/movie', {
    page: String(page),
    'primary_release_date.gte': isoDay(new Date(now.getTime() - 90 * DAY)),
    'primary_release_date.lte': isoDay(now),
    sort_by: 'popularity.desc',
    'vote_count.gte': '40',
    include_adult: 'false',
  })));
  if (!pages[0]) return [];
  const films = pages.flatMap((p) => p?.results ?? []).filter(usable).map(toFilm);
  writeCache(key, films);
  return films;
}

/** Highly rated films few people have seen, in the given TMDB genre ids. Saved for 3 days. */
export async function hiddenGems(genreIds: number[]): Promise<TmdbFilm[]> {
  const key = `home:gems:v2:${genreIds.join('-')}`;
  const cached = readCache<TmdbFilm[]>(key, 3 * DAY);
  if (cached) return cached;
  const pages = await Promise.all([1, 2, 3].map((page) => get<{ results?: RawMovie[] }>('/discover/movie', {
    with_genres: genreIds.join('|'),
    'vote_average.gte': '7.2',
    'vote_count.gte': '150',
    'vote_count.lte': '2500',
    sort_by: 'vote_average.desc',
    include_adult: 'false',
    page: String(page),
  })));
  if (pages.every((p) => !p)) return [];
  const films = pages.flatMap((p) => p?.results ?? []).filter(usable).map(toFilm);
  writeCache(key, films);
  return films;
}

/** TMDB genre name to id, for discover queries. */
export const GENRE_NAMES: Record<number, string> = GENRES;
export const GENRE_IDS: Record<string, number> = Object.fromEntries(Object.entries(GENRES).map(([id, name]) => [name, Number(id)]));

export type FilmFacts = {
  runtimeMinutes: number | null;
  certification: string | null;
  /** TMDB's tagline, else the first sentence of the overview. Null when neither exists. */
  logline: string | null;
};

/** The first sentence of an overview, trimmed to about 140 characters. */
function firstSentence(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  const m = t.match(/^.{20,}?[.!?](?=\s|$)/);
  const s = (m ? m[0] : t).trim();
  return s.length > 140 ? `${s.slice(0, 137).replace(/\s+\S*$/, '')}…` : s;
}

/** Runtime and US age rating from TMDB alone (no OMDb), cached 30 days. Used by Pick of the Day. */
export async function filmFacts(tmdbId: number): Promise<FilmFacts> {
  type Raw = { runtime?: number | null; tagline?: string | null; overview?: string | null; release_dates?: { results?: { iso_3166_1: string; release_dates: { certification?: string }[] }[] } };
  const data = await cachedGet<Raw>(`/movie/${tmdbId}`, { append_to_response: 'release_dates' }, 30 * DAY);
  const us = data?.release_dates?.results?.find((r) => r.iso_3166_1 === 'US');
  const cert = us?.release_dates.map((d) => d.certification?.trim()).find(Boolean) ?? null;
  const logline = data?.tagline?.trim() || firstSentence(data?.overview ?? '');
  return { runtimeMinutes: data?.runtime || null, certification: cert, logline };
}
