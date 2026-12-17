import type { FilmDetails, SearchResult } from './types';

const OMDB_KEY = process.env.EXPO_PUBLIC_OMDB_KEY;
const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;

const OMDB_URL = 'https://www.omdbapi.com/';
const TMDB_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

export class MissingKeyError extends Error {
  constructor(name: string) {
    super(`${name} is missing. Add it to your .env file and restart Expo.`);
  }
}

const clean = (v: string | undefined | null) => (v && v !== 'N/A' ? v : null);
const list = (v: string | undefined | null) =>
  clean(v)
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean) ?? [];

async function omdb(params: Record<string, string>) {
  if (!OMDB_KEY) throw new MissingKeyError('EXPO_PUBLIC_OMDB_KEY');
  const qs = new URLSearchParams({ apikey: OMDB_KEY, ...params });
  const res = await fetch(`${OMDB_URL}?${qs}`);
  if (!res.ok) throw new Error(`OMDb request failed (${res.status})`);
  return res.json();
}

export async function searchFilms(query: string): Promise<SearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const data = await omdb({ s: q, type: 'movie' });
  if (data.Response === 'False') return [];
  return (data.Search ?? []).map((r: Record<string, string>) => ({
    imdbID: r.imdbID,
    title: r.Title,
    year: r.Year,
    poster: clean(r.Poster),
  }));
}

async function tmdbImages(imdbID: string) {
  if (!TMDB_KEY) return { poster: null, backdrop: null };
  try {
    const qs = new URLSearchParams({ api_key: TMDB_KEY, external_source: 'imdb_id' });
    const res = await fetch(`${TMDB_URL}/find/${imdbID}?${qs}`);
    if (!res.ok) return { poster: null, backdrop: null };
    const data = await res.json();
    const movie = data.movie_results?.[0];
    return {
      poster: movie?.poster_path ? `${TMDB_IMG}/w500${movie.poster_path}` : null,
      backdrop: movie?.backdrop_path ? `${TMDB_IMG}/w1280${movie.backdrop_path}` : null,
    };
  } catch {
    return { poster: null, backdrop: null };
  }
}

export async function getFilm(imdbID: string): Promise<FilmDetails> {
  const [d, images] = await Promise.all([omdb({ i: imdbID, plot: 'short' }), tmdbImages(imdbID)]);
  if (d.Response === 'False') throw new Error(d.Error ?? 'Film not found');
  const runtime = parseInt(d.Runtime, 10);
  const rt = (d.Ratings ?? []).find((r: { Source: string }) => r.Source === 'Rotten Tomatoes');
  return {
    imdbID,
    title: d.Title,
    year: d.Year,
    rated: clean(d.Rated),
    runtimeMinutes: Number.isFinite(runtime) ? runtime : null,
    genres: list(d.Genre),
    director: clean(d.Director),
    countries: list(d.Country),
    writer: clean(d.Writer),
    actors: list(d.Actors),
    logline: clean(d.Plot),
    imdbRating: clean(d.imdbRating),
    rottenTomatoes: rt?.Value ?? null,
    metacritic: clean(d.Metascore),
    poster: images.poster ?? clean(d.Poster),
    backdrop: images.backdrop,
  };
}

export function formatRuntime(minutes: number | null) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

export type DiscoverFilm = {
  imdbID: string;
  title: string;
  year: string;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  runtimeMinutes: number | null;
};

/**
 * Well-loved films from TMDB, used to fill a party deck when the group's own lists run short.
 * Skips anything in `exclude` (IMDb ids). Returns at most `count` films, in random order.
 */
export async function discoverFilms(count: number, exclude: Set<string>): Promise<DiscoverFilm[]> {
  if (!TMDB_KEY || count <= 0) return [];
  const pages = [1, 2, 3, 4, 5, 6, 7, 8].sort(() => Math.random() - 0.5).slice(0, 3);
  const lists = await Promise.all(
    pages.flatMap((page) =>
      ['top_rated', 'popular'].map(async (list) => {
        const qs = new URLSearchParams({ api_key: TMDB_KEY, page: String(page) });
        const res = await fetch(`${TMDB_URL}/movie/${list}?${qs}`);
        if (!res.ok) return [];
        const data = await res.json();
        return (data.results ?? []) as { id: number; adult?: boolean }[];
      }),
    ),
  );
  const ids = [...new Set(lists.flat().filter((m) => !m.adult).map((m) => m.id))].sort(() => Math.random() - 0.5);

  const out: DiscoverFilm[] = [];
  for (let i = 0; i < ids.length && out.length < count; i += 10) {
    const batch = await Promise.all(
      ids.slice(i, i + 10).map(async (id) => {
        const qs = new URLSearchParams({ api_key: TMDB_KEY, append_to_response: 'external_ids' });
        const res = await fetch(`${TMDB_URL}/movie/${id}?${qs}`);
        if (!res.ok) return null;
        const m = await res.json();
        const imdbID: string | undefined = m.imdb_id ?? m.external_ids?.imdb_id;
        if (!imdbID || exclude.has(imdbID)) return null;
        return {
          imdbID,
          title: m.title as string,
          year: (m.release_date as string | undefined)?.slice(0, 4) ?? '',
          poster: m.poster_path ? `${TMDB_IMG}/w500${m.poster_path}` : null,
          backdrop: m.backdrop_path ? `${TMDB_IMG}/w1280${m.backdrop_path}` : null,
          genres: ((m.genres ?? []) as { name: string }[]).map((g) => g.name),
          runtimeMinutes: m.runtime || null,
        } satisfies DiscoverFilm;
      }),
    );
    for (const f of batch) {
      if (f && out.length < count && !exclude.has(f.imdbID)) {
        exclude.add(f.imdbID);
        out.push(f);
      }
    }
  }
  return out;
}
