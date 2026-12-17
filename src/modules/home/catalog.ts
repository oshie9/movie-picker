import type { LogEntry } from '@/lib/types';

import { discoverFilms, GENRE_NAMES, keywordIds, relatedTo, tmdbIdFor, type TmdbFilm } from './tmdb';

/**
 * Everything Discover can show beyond your core rows. On each open (and each pull to refresh)
 * 8 to 10 of these are drawn at random, weighted, so the page keeps changing. Only the rows drawn
 * are fetched, and every fetch goes through the shared cache, so opening Discover stays fast.
 */

export type Theme = {
  id: string;
  title: string;
  /** TMDB keyword names, resolved to ids once and cached. Any of them matches. */
  keywords?: string[];
  /** TMDB genre ids: `genres` any-of, `without` none-of. */
  genres?: number[];
  without?: number[];
  extra?: Record<string, string>;
};

/** Theme worlds. Genre ids: 35 Comedy, 18 Drama, 53 Thriller, 878 Sci-Fi, 10749 Romance, 10751 Family, 16 Animation, 27 Horror, 80 Crime, 9648 Mystery, 12 Adventure, 99 Documentary. */
export const THEMES: Theme[] = [
  { id: 'cozy', title: 'Cozy Rainy-Day Films', genres: [35, 10749, 10751, 16], without: [27, 53, 80, 10752], extra: { 'vote_average.gte': '7', 'with_runtime.lte': '125' } },
  { id: 'slow-burn', title: 'Slow-Burn Thrillers', keywords: ['slow burn'], genres: [53, 9648, 80, 18] },
  { id: 'twists', title: 'Twist Endings', keywords: ['twist ending', 'plot twist'] },
  { id: 'mind', title: 'Mind-Bending', keywords: ['mindfuck', 'time loop', 'alternate reality', 'dream'], genres: [878, 9648, 53] },
  { id: 'heists', title: 'Heists and Cons', keywords: ['heist', 'con artist'] },
  { id: 'coming-of-age', title: 'Coming of Age', keywords: ['coming of age'] },
  { id: 'true-story', title: 'Based on a True Story', keywords: ['based on true story'] },
  { id: 'feel-good', title: 'Feel-Good Favourites', keywords: ['feel-good'], without: [27] },
  { id: 'neo-noir', title: 'Neo-Noir Nights', keywords: ['neo-noir'] },
  { id: 'cult', title: 'Cult Classics', keywords: ['cult film'] },
  { id: 'survival', title: 'Against All Odds', keywords: ['survival'] },
  { id: 'road-trip', title: 'Road Trips', keywords: ['road trip', 'road movie'] },
  { id: 'space', title: 'Lost in Space', keywords: ['space travel', 'outer space'], genres: [878] },
  { id: 'one-night', title: 'One Wild Night', keywords: ['one night'] },
  { id: 'small-town', title: 'Small-Town Secrets', keywords: ['small town'], genres: [9648, 53, 18, 27] },
  { id: 'docs', title: 'Documentaries That Stay With You', genres: [99], extra: { 'vote_average.gte': '7.5' } },
];

export type Door = {
  id: string; title: string; subtitle: string; params: Record<string, string>;
  /** Page title for See All, when it isn't "Best of the <title>" or "<title> <subtitle>". */
  heading?: string;
};

const decade = (from: number): Door => ({
  id: `decade-${from}`,
  title: from >= 2000 ? `${from}s` : `${String(from).slice(2)}s`,
  subtitle: `${from}–${from + 9}`,
  params: { 'primary_release_date.gte': `${from}-01-01`, 'primary_release_date.lte': `${from + 9}-12-31` },
});
export const DECADES: Door[] = [1960, 1970, 1980, 1990, 2000, 2010].map(decade);

const country = (id: string, title: string, codes: string, lang?: string): Door => ({
  id: `country-${id}`, title, subtitle: 'Cinema',
  params: { with_origin_country: codes, ...(lang ? { with_original_language: lang } : {}) },
});
export const COUNTRIES: Door[] = [
  country('kr', 'Korea', 'KR', 'ko'),
  country('jp', 'Japan', 'JP', 'ja'),
  country('fr', 'France', 'FR', 'fr'),
  country('it', 'Italy', 'IT', 'it'),
  country('es', 'Spain', 'ES', 'es'),
  country('mx', 'Mexico', 'MX', 'es'),
  country('in', 'India', 'IN'),
  country('uk', 'Britain', 'GB', 'en'),
  country('nordic', 'Scandinavia', 'DK|SE|NO|FI'),
  country('de', 'Germany', 'DE', 'de'),
  country('hk', 'Hong Kong', 'HK'),
  country('br', 'Brazil', 'BR', 'pt'),
];
/** Every decade from the 1920s to the 2020s, with full names ("1970s"), for Explore by Decade. */
export const ALL_DECADES: Door[] = Array.from({ length: 11 }, (_, i) => 1920 + i * 10).map((from) => ({ ...decade(from), title: `${from}s` }));

/** Genre pages for Browse Genres (`door:genre-<id>`). Highest-voted well-loved films first. */
export const genreDoor = (id: number, name: string): Door => ({
  id: `genre-${id}`, title: name, subtitle: 'Films', heading: name, params: { with_genres: String(id) },
});
const genreDoorFor = (id: string) => {
  const m = /^genre-(\d+)$/.exec(id);
  return m && GENRE_NAMES[Number(m[1])] ? genreDoor(Number(m[1]), GENRE_NAMES[Number(m[1])]) : undefined;
};

export const doorById = (id: string) => [...ALL_DECADES, ...DECADES, ...COUNTRIES].find((d) => d.id === id) ?? genreDoorFor(id);

/** A door's films: well-loved, most-voted first, with a big enough pool to shuffle. */
export function doorFilms(door: Door, pages = [1, 2]) {
  return discoverFilms({ ...door.params, sort_by: 'vote_count.desc', 'vote_average.gte': '6.8', 'vote_count.gte': '150' }, pages);
}

export async function themeFilms(theme: Theme): Promise<TmdbFilm[]> {
  const params: Record<string, string> = { sort_by: 'vote_count.desc', 'vote_count.gte': '200', 'vote_average.gte': '6.5', ...theme.extra };
  if (theme.keywords) {
    const ids = await keywordIds(theme.keywords);
    if (!ids.length) return [];
    params.with_keywords = ids.join('|');
  }
  if (theme.genres) params.with_genres = theme.genres.join('|');
  if (theme.without) params.without_genres = theme.without.join(',');
  return discoverFilms(params, [1, 2, 3]);
}

/** A row that can be drawn. `weight` sets how often it comes up. */
export type Candidate = {
  id: string;
  title: string;
  eyebrow?: string;
  weight: number;
  group: 'because' | 'theme' | 'decade' | 'country' | 'core';
  load?: () => Promise<TmdbFilm[]>;
};

/** Your "loved" films: 4.5 stars and up, or favourites. Each can get its own Because row. */
export const lovedFilms = (entries: LogEntry[]) =>
  entries.filter((e) => e.status === 'watched' && ((e.rating ?? 0) >= 4.5 || e.favorite));

export function candidates(entries: LogEntry[], tasteGenreIds: number[]): Candidate[] {
  const list: Candidate[] = [];
  for (const e of lovedFilms(entries)) {
    list.push({
      id: `because-${e.imdbID}`, eyebrow: 'BECAUSE YOU LOVED', title: e.title, weight: 3, group: 'because',
      load: async () => { const id = await tmdbIdFor(e.imdbID); return id ? relatedTo(id) : []; },
    });
  }
  for (const t of THEMES) list.push({ id: `theme-${t.id}`, title: t.title, weight: 1.4, group: 'theme', load: () => themeFilms(t) });
  for (const d of DECADES) {
    list.push({
      id: `row-${d.id}`, eyebrow: 'BEST OF THE', title: d.title, weight: 0.6, group: 'decade',
      // Lean decade rows toward your favourite genres.
      load: () => discoverFilms({ ...d.params, sort_by: 'vote_count.desc', 'vote_average.gte': '7', ...(tasteGenreIds.length ? { with_genres: tasteGenreIds.join('|') } : {}) }),
    });
  }
  for (const c of COUNTRIES) {
    list.push({ id: `row-${c.id}`, eyebrow: 'WORLD CINEMA', title: `From ${c.title}`, weight: 0.7, group: 'country', load: () => doorFilms(c) });
  }
  for (const id of ['hidden-gems', 'director', 'trending', 'new-releases']) list.push({ id, title: '', weight: 1.6, group: 'core' });
  return list;
}

/** Most rows of one kind in a single draw, so every open has a mix. */
export const GROUP_LIMIT: Record<Candidate['group'], number> = { because: 3, theme: 3, decade: 1, country: 1, core: 3 };
