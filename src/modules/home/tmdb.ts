import Storage from 'expo-sqlite/kv-store';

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

function readCache<T>(key: string, maxAge: number): T | undefined {
  try {
    const raw = Storage.getItemSync(key);
    if (!raw) return undefined;
    const { at, value } = JSON.parse(raw) as { at: number; value: T };
    return Date.now() - at < maxAge ? value : undefined;
  } catch {
    return undefined;
  }
}

function writeCache(key: string, value: unknown) {
  try {
    Storage.setItemSync(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // A full or broken cache only costs a refetch.
  }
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
 * this film also liked) and tops up with "similar" (same genres and keywords) when that list is short.
 * Saved for 3 days.
 */
export async function relatedTo(tmdbId: number): Promise<TmdbFilm[]> {
  const key = `home:related:v1:${tmdbId}`;
  const cached = readCache<TmdbFilm[]>(key, 3 * DAY);
  if (cached) return cached;
  const recs = await get<{ results?: RawMovie[] }>(`/movie/${tmdbId}/recommendations`);
  if (!recs) return [];
  let raw = (recs.results ?? []).filter(usable);
  if (raw.length < 12) {
    const similar = await get<{ results?: RawMovie[] }>(`/movie/${tmdbId}/similar`);
    const seen = new Set(raw.map((m) => m.id));
    raw = raw.concat((similar?.results ?? []).filter((m) => usable(m) && !seen.has(m.id)));
  }
  const films = raw.filter((m) => m.id !== tmdbId).map(toFilm);
  writeCache(key, films);
  return films;
}

/** This week's most talked-about films, for people who have not rated anything yet. Saved for 1 day. */
export async function trendingFilms(): Promise<TmdbFilm[]> {
  const key = 'home:trending:v1';
  const cached = readCache<TmdbFilm[]>(key, DAY);
  if (cached) return cached;
  const data = await get<{ results?: RawMovie[] }>('/trending/movie/week');
  if (!data) return [];
  const films = (data.results ?? []).filter(usable).map(toFilm);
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
