/**
 * One TMDB lookup per film page, shared by the trailer, Cast & Crew and stills modules.
 * `/find` (IMDb id to TMDB id) plus one `/movie` call with videos, credits and images appended,
 * cached in memory for the session so every module on the page reuses the same request.
 */
import Storage from 'expo-sqlite/kv-store';

import { cachedJson, DAY } from '@/design';

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
/** Saved on the phone so a film page opens with its extras at once, even offline. */
const CACHE_PREFIX = 'film-page:extras:v1:';
const CACHE_DAYS = 7;
const TMDB_URL = 'https://api.themoviedb.org/3';
export const TMDB_IMG = 'https://image.tmdb.org/t/p';

export type Trailer = { key: string; name: string };
export type Person = { id: number; name: string; role: string; photo: string | null };
export type Still = { thumb: string; full: string; aspect: number };
export type FilmExtras = { tmdbId: number; trailer: Trailer | null; people: Person[]; stills: Still[] };

/** TMDB GET through the shared on-device cache (instant repeats, works offline once seen). */
export async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  if (!TMDB_KEY) return null;
  const qs = new URLSearchParams({ api_key: TMDB_KEY, ...params });
  return cachedJson<T>(`${TMDB_URL}${path}?${qs}`, { fresh: DAY });
}

type RawVideo = { key: string; name: string; site: string; type: string; official?: boolean; iso_639_1?: string };
type RawCast = { id: number; name: string; character?: string; profile_path?: string | null; order?: number };
type RawCrew = { id: number; name: string; job?: string; profile_path?: string | null };
type RawImage = { file_path: string; aspect_ratio: number; iso_639_1: string | null; vote_average: number };
type RawMovie = {
  videos?: { results: RawVideo[] };
  credits?: { cast: RawCast[]; crew: RawCrew[] };
  images?: { backdrops: RawImage[] };
};

/** Best trailer: official YouTube trailer in English, then any trailer, then a teaser. */
function pickTrailer(videos: RawVideo[]): Trailer | null {
  const yt = videos.filter((v) => v.site === 'YouTube');
  const score = (v: RawVideo) =>
    (v.type === 'Trailer' ? 4 : v.type === 'Teaser' ? 1 : -10) + (v.official ? 2 : 0) + (v.iso_639_1 === 'en' ? 1 : 0);
  const best = yt.sort((a, b) => score(b) - score(a))[0];
  return best && score(best) > 0 ? { key: best.key, name: best.name } : null;
}

const CREW_JOBS = ['Screenplay', 'Writer', 'Director of Photography', 'Original Music Composer'];

/** Directors first (as Apple TV does), then the top-billed cast, then key crew. */
function pickPeople(cast: RawCast[], crew: RawCrew[]): Person[] {
  const photo = (p?: string | null) => (p ? `${TMDB_IMG}/w185${p}` : null);
  const seen = new Set<number>();
  const out: Person[] = [];
  const add = (id: number, name: string, role: string, p?: string | null) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, name, role, photo: photo(p) });
  };
  crew.filter((c) => c.job === 'Director').forEach((c) => add(c.id, c.name, 'Director', c.profile_path));
  [...cast].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).slice(0, 14)
    .forEach((c) => add(c.id, c.name, c.character || 'Cast', c.profile_path));
  CREW_JOBS.forEach((job) => crew.filter((c) => c.job === job).slice(0, 2)
    .forEach((c) => add(c.id, c.name, job === 'Original Music Composer' ? 'Music' : job === 'Director of Photography' ? 'Cinematography' : 'Writer', c.profile_path)));
  return out;
}

/** Text-free stills first (they read as frames from the film), best voted, up to 14. */
function pickStills(images: RawImage[]): Still[] {
  return [...images]
    .sort((a, b) => (a.iso_639_1 === null ? 0 : 1) - (b.iso_639_1 === null ? 0 : 1) || b.vote_average - a.vote_average)
    .slice(0, 14)
    .map((i) => ({ thumb: `${TMDB_IMG}/w780${i.file_path}`, full: `${TMDB_IMG}/w1280${i.file_path}`, aspect: i.aspect_ratio || 16 / 9 }));
}

async function load(imdbID: string): Promise<FilmExtras | null> {
  const found = await tmdb<{ movie_results: { id: number }[] }>(`/find/${imdbID}`, { external_source: 'imdb_id' });
  const tmdbId = found?.movie_results?.[0]?.id;
  if (!tmdbId) return null;
  const m = await tmdb<RawMovie>(`/movie/${tmdbId}`, {
    append_to_response: 'videos,credits,images',
    include_image_language: 'null,en',
  });
  if (!m) return null;
  return {
    tmdbId,
    trailer: pickTrailer(m.videos?.results ?? []),
    people: pickPeople(m.credits?.cast ?? [], m.credits?.crew ?? []),
    stills: pickStills(m.images?.backdrops ?? []),
  };
}

const cache = new Map<string, Promise<FilmExtras | null>>();

type Saved = { at: number; value: FilmExtras };

/** The saved copy, fresh or not (a stale copy still beats a blank page offline). */
export function savedExtras(imdbID: string): { value: FilmExtras; fresh: boolean } | null {
  try {
    const raw = Storage.getItemSync(CACHE_PREFIX + imdbID);
    if (!raw) return null;
    const { at, value } = JSON.parse(raw) as Saved;
    return { value, fresh: Date.now() - at < CACHE_DAYS * 864e5 };
  } catch {
    return null;
  }
}

function save(imdbID: string, value: FilmExtras) {
  try {
    Storage.setItemSync(CACHE_PREFIX + imdbID, JSON.stringify({ at: Date.now(), value } satisfies Saved));
  } catch {
    // A full cache only costs a refetch.
  }
}

export function filmExtras(imdbID: string) {
  let p = cache.get(imdbID);
  if (!p) {
    const saved = savedExtras(imdbID);
    p = saved?.fresh
      ? Promise.resolve(saved.value)
      : load(imdbID).then((r) => {
        if (r) save(imdbID, r);
        // Offline: fall back to an old copy; a failed lookup is retried next time the page opens.
        else cache.delete(imdbID);
        return r ?? saved?.value ?? null;
      });
    cache.set(imdbID, p);
  }
  return p;
}

/** TMDB movie id to IMDb id, for opening a film page from TMDB data (a person's films). */
export async function imdbIdFor(tmdbId: number): Promise<string | null> {
  const r = await tmdb<{ imdb_id?: string | null }>(`/movie/${tmdbId}/external_ids`);
  return r?.imdb_id || null;
}
