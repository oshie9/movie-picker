import { starString } from '@/lib/store';
import type { LogEntry } from '@/lib/types';
import { getRecsSettings, recommendFromSeeds } from '@/modules/recs';

import type { DeckFilm } from '../swipe-deck';

/**
 * Builds the deck for a pass-the-phone party from this phone's log plus TMDB.
 *
 * In plain words, the deck is a mix of:
 * 1. Your watchlist: films you already said you want to see (up to 40% of the deck).
 * 2. Picks from your taste: TMDB's "people who liked this also liked" lists for your highest-rated
 *    films. A film suggested by several films you loved ranks higher (up to 40%).
 * 3. Well-loved films in the chosen genres to fill the rest, so the deck works even with an empty log.
 * Films you've logged as watched are left out unless "Include rewatches" is on, in which case your
 * best-rated films can come up too. With a time budget, anything longer is left out.
 * Optionally one Wildcard: a lesser-known, highly rated film from outside your usual picks (outside
 * the chosen genres when you chose some), slipped in somewhere in the middle.
 * Each player later sees the deck in their own shuffled order.
 */

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
const TMDB_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

/** Genre chips, as TMDB names them, with TMDB's ids. Labels are shortened where it helps. */
export const GENRES: { id: number; name: string; label: string }[] = [
  { id: 28, name: 'Action', label: 'Action' },
  { id: 12, name: 'Adventure', label: 'Adventure' },
  { id: 16, name: 'Animation', label: 'Animation' },
  { id: 35, name: 'Comedy', label: 'Comedy' },
  { id: 80, name: 'Crime', label: 'Crime' },
  { id: 99, name: 'Documentary', label: 'Documentary' },
  { id: 18, name: 'Drama', label: 'Drama' },
  { id: 10751, name: 'Family', label: 'Family' },
  { id: 14, name: 'Fantasy', label: 'Fantasy' },
  { id: 36, name: 'History', label: 'History' },
  { id: 27, name: 'Horror', label: 'Horror' },
  { id: 10402, name: 'Music', label: 'Music' },
  { id: 9648, name: 'Mystery', label: 'Mystery' },
  { id: 10749, name: 'Romance', label: 'Romance' },
  { id: 878, name: 'Science Fiction', label: 'Sci-Fi' },
  { id: 53, name: 'Thriller', label: 'Thriller' },
  { id: 10752, name: 'War', label: 'War' },
  { id: 37, name: 'Western', label: 'Western' },
];
const GENRE_BY_ID = new Map(GENRES.map((g) => [g.id, g.name]));

/** OMDb (IMDb) genre names that differ from TMDB's. */
const OMDB_TO_TMDB: Record<string, string> = { 'Sci-Fi': 'Science Fiction', Musical: 'Music', Biography: 'History' };
const normalGenre = (g: string) => OMDB_TO_TMDB[g] ?? g;

const filmKey = (title: string, year: string | null) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '')}|${(year ?? '').slice(0, 4)}`;

export type DeckOptions = {
  size: number;
  /** TMDB genre names. Empty means any genre. */
  genres: string[];
  includeRewatches: boolean;
  /** Your watchlist films join the deck (default true). */
  includeWatchlist?: boolean;
  /** Longest film allowed, in minutes. Null = no limit. */
  maxMinutes: number | null;
  wildcard: boolean;
};

type RawMovie = {
  id: number;
  title?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genre_ids?: number[];
  overview?: string;
  vote_count?: number;
  vote_average?: number;
  adult?: boolean;
};

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  if (!TMDB_KEY) return null;
  try {
    const qs = new URLSearchParams({ api_key: TMDB_KEY, ...params });
    const res = await fetch(`${TMDB_URL}${path}?${qs}`);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

function fromTmdb(m: RawMovie): DeckFilm {
  return {
    key: `tmdb:${m.id}`,
    tmdbId: m.id,
    title: m.title ?? 'Untitled',
    year: m.release_date?.slice(0, 4) ?? null,
    poster: m.poster_path ? `${TMDB_IMG}/w500${m.poster_path}` : null,
    backdrop: m.backdrop_path ? `${TMDB_IMG}/w1280${m.backdrop_path}` : null,
    genres: (m.genre_ids ?? []).map((id) => GENRE_BY_ID.get(id)).filter((g): g is string => !!g),
    overview: m.overview || null,
  };
}

function fromLog(e: LogEntry, reason: string): DeckFilm {
  return {
    key: `imdb:${e.imdbID}`,
    imdbID: e.imdbID,
    title: e.title,
    year: e.year,
    poster: e.poster,
    backdrop: e.backdrop,
    genres: e.genres,
    runtimeMinutes: e.runtimeMinutes,
    reason,
  };
}

const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** TMDB ids of logged films, so a TMDB suggestion for something you've seen can be dropped. */
async function tmdbIdForImdb(imdbID: string) {
  const data = await tmdb<{ movie_results?: { id: number }[] }>(`/find/${imdbID}`, { external_source: 'imdb_id' });
  return data?.movie_results?.[0]?.id ?? null;
}

const runtimes = new Map<number, number | null>();

/** Runtime in minutes from TMDB (cached for the session). */
async function runtimeOf(tmdbId: number) {
  if (runtimes.has(tmdbId)) return runtimes.get(tmdbId) ?? null;
  const data = await tmdb<{ runtime?: number | null }>(`/movie/${tmdbId}`);
  const minutes = data?.runtime || null;
  runtimes.set(tmdbId, minutes);
  return minutes;
}

/** Fills in runtimes for TMDB films and drops those over the limit (unknown runtimes are kept). */
async function withinBudget(films: DeckFilm[], maxMinutes: number | null, want: number) {
  if (!maxMinutes) return films;
  const out: DeckFilm[] = [];
  for (let i = 0; i < films.length && out.length < want; i += 10) {
    const batch = films.slice(i, i + 10);
    const minutes = await Promise.all(batch.map((f) => (f.tmdbId && f.runtimeMinutes == null ? runtimeOf(f.tmdbId) : f.runtimeMinutes ?? null)));
    batch.forEach((f, j) => {
      const m = minutes[j];
      if (m == null || m <= maxMinutes) out.push({ ...f, runtimeMinutes: m });
    });
  }
  return out;
}

export async function buildLocalDeck(entries: LogEntry[], options: DeckOptions): Promise<DeckFilm[]> {
  const { size, includeRewatches, maxMinutes } = options;
  const wanted = new Set(options.genres);
  const genreOk = (genres: string[]) => !wanted.size || genres.some((g) => wanted.has(normalGenre(g)));
  const timeOk = (minutes: number | null | undefined) => !maxMinutes || minutes == null || minutes <= maxMinutes;
  const ownQuota = Math.ceil(size * 0.4);
  const pickQuota = Math.ceil(size * 0.4);

  const watched = entries.filter((e) => e.status === 'watched');
  const seenKeys = new Set(watched.map((e) => filmKey(e.title, e.year)));
  const used = new Set<string>(); // filmKey of everything already in the deck
  const fresh = (film: DeckFilm) => {
    const k = filmKey(film.title, film.year);
    return !used.has(k) && (includeRewatches || !seenKeys.has(k));
  };
  const take = (film: DeckFilm, into: DeckFilm[]) => {
    if (!fresh(film)) return false;
    used.add(filmKey(film.title, film.year));
    into.push(film);
    return true;
  };

  // 1. Watchlist (and, with rewatches on, your best-rated films).
  const own: DeckFilm[] = [];
  // Watchlist off: leave those films out entirely, so recs and fill can't slip them back in either.
  const watchlist = options.includeWatchlist === false ? [] : entries;
  if (options.includeWatchlist === false) {
    entries.filter((x) => x.status === 'watchlist').forEach((x) => used.add(filmKey(x.title, x.year)));
  }
  for (const e of shuffle(watchlist.filter((x) => x.status === 'watchlist' && genreOk(x.genres) && timeOk(x.runtimeMinutes)))) {
    take(fromLog(e, 'On your watchlist'), own);
  }
  if (includeRewatches) {
    const loved = watched.filter((e) => ((e.rating ?? 0) >= 4 || e.favorite) && genreOk(e.genres) && timeOk(e.runtimeMinutes));
    for (const e of shuffle(loved)) {
      take(fromLog(e, e.rating ? `Rewatch · you gave it ${starString(e.rating)}` : 'Rewatch · a favourite'), own);
    }
  }

  // 2. Picks from your taste: the shared engine (src/modules/recs) when its Party switch is on, with
  // a reason per card ("Because you loved X and Y"); the older related-list weighting otherwise or if it fails.
  let tasteMovies: RawMovie[] = [];
  const smartPicks = async (): Promise<DeckFilm[]> => {
    if (!getRecsSettings().party) return [];
    const seeds = watched
      .filter((e) => (e.rating ?? 0) >= 3.5 || e.favorite)
      .sort((a, b) => (b.rating ?? 0) + (b.favorite ? 0.5 : 0) - ((a.rating ?? 0) + (a.favorite ? 0.5 : 0)))
      .slice(0, 8)
      .map((e) => ({
        imdbID: e.imdbID, title: e.title, weight: (e.rating ?? 3.5) - 2.75 + (e.favorite ? 1 : 0),
        verb: ((e.rating ?? 0) >= 4.5 || e.favorite ? 'loved' : 'liked') as 'loved' | 'liked',
      }));
    if (!seeds.length) return [];
    const recs = await recommendFromSeeds(seeds, { limit: 40, depth: 40, exclude: includeRewatches ? undefined : { keys: seenKeys } }).catch(() => []);
    // The wildcard looks just outside these, so hand it the same films in TMDB's raw shape.
    tasteMovies = recs.map((r) => ({
      id: r.tmdbId, title: r.title, release_date: r.year, poster_path: r.posterPath,
      backdrop_path: r.backdrop ? r.backdrop.replace(/^.*\/w1280/, '') : null,
      genre_ids: r.genres.map((g) => GENRES.find((x) => x.name === g)?.id).filter((id): id is number => id != null),
      overview: r.overview, vote_average: r.voteAverage, vote_count: r.voteCount,
    }));
    // A little shuffle so each party gets a new mix, with the closest matches still most likely.
    return recs
      .map((r) => ({ r, key: r.score * (0.75 + Math.random() * 0.5) }))
      .sort((a, b) => b.key - a.key)
      .map(({ r }) => ({
        key: `tmdb:${r.tmdbId}`, tmdbId: r.tmdbId, title: r.title, year: r.year || null,
        poster: r.posterPath ? `${TMDB_IMG}/w500${r.posterPath}` : r.poster, backdrop: r.backdrop, genres: r.genres,
        overview: r.overview || null, reason: r.tasteReason,
      }));
  };
  const legacyPicks = async (): Promise<DeckFilm[]> => {
    const seeds = [...watched]
      .filter((e) => (e.rating ?? 0) >= 3.5 || e.favorite)
      .sort((a, b) => (b.rating ?? 0) + (b.favorite ? 0.5 : 0) - ((a.rating ?? 0) + (a.favorite ? 0.5 : 0)))
      .slice(0, 6);
    const scored = new Map<number, { movie: RawMovie; score: number; because: LogEntry; best: number }>();
    await Promise.all(
      seeds.map(async (seed) => {
        const id = await tmdbIdForImdb(seed.imdbID);
        if (!id) return;
        const data = await tmdb<{ results?: RawMovie[] }>(`/movie/${id}/recommendations`);
        const weight = (seed.rating ?? 3.5) - 2.75 + (seed.favorite ? 1 : 0);
        (data?.results ?? []).forEach((m, i) => {
          if (m.adult) return;
          const points = weight / (1 + i / 4);
          const row = scored.get(m.id) ?? { movie: m, score: 0, because: seed, best: 0 };
          row.score += points;
          if (points > row.best) {
            row.best = points;
            row.because = seed;
          }
          scored.set(m.id, row);
        });
      }),
    );
    const ranked = [...scored.values()]
      .map((r) => ({ ...r, key: r.score + Math.random() * 0.6 }))
      .sort((a, b) => b.key - a.key);
    tasteMovies = [...tasteMovies, ...ranked.map((r) => r.movie)];
    const pickCandidates = ranked
      .map((r) => ({ ...fromTmdb(r.movie), reason: `Because you liked ${r.because.title}` }))
      .filter((f) => genreOk(f.genres) && fresh(f));
    return pickCandidates;
  };
  const smart = (await smartPicks()).filter((f) => genreOk(f.genres) && fresh(f));
  const pickCandidates = smart.length >= pickQuota ? smart : [...smart, ...(await legacyPicks())];
  const picks: DeckFilm[] = [];
  for (const film of await withinBudget(pickCandidates, maxMinutes, pickQuota + 6)) take(film, picks);

  // 3. Well-loved films in the chosen genres (TMDB filters by runtime itself).
  const genreIds = GENRES.filter((g) => wanted.has(g.name)).map((g) => g.id).join('|');
  const base: Record<string, string> = {
    include_adult: 'false',
    'vote_count.gte': '400',
    ...(genreIds ? { with_genres: genreIds } : {}),
    ...(maxMinutes ? { 'with_runtime.lte': String(maxMinutes), 'with_runtime.gte': '60' } : {}),
  };
  const pages = shuffle([1, 2, 3, 4, 5, 6]).slice(0, 3);
  const lists = await Promise.all([
    ...pages.map((page) => tmdb<{ results?: RawMovie[] }>('/discover/movie', { ...base, sort_by: 'vote_average.desc', page: String(page) })
      .then((d) => (d?.results ?? []).map((m) => ({ ...fromTmdb(m), reason: 'Highly rated' })))),
    tmdb<{ results?: RawMovie[] }>('/discover/movie', { ...base, sort_by: 'popularity.desc', page: String(1 + Math.floor(Math.random() * 3)) })
      .then((d) => (d?.results ?? []).map((m) => ({ ...fromTmdb(m), reason: 'Popular right now' }))),
  ]);
  const fill: DeckFilm[] = [];
  for (const film of shuffle(lists.flat())) take(film, fill);

  // Mix: up to 40% your own list, up to 40% taste picks, the rest from the fill; top up from whatever is left.
  const slots = options.wildcard ? size - 1 : size;
  const deck: DeckFilm[] = [...own.slice(0, ownQuota), ...picks.slice(0, pickQuota)].slice(0, slots);
  for (const film of [...fill, ...own.slice(ownQuota), ...picks.slice(pickQuota)]) {
    if (deck.length >= slots) break;
    deck.push(film);
  }

  if (options.wildcard) {
    const card = await findWildcard(tasteMovies, wanted, maxMinutes, (f) => fresh(f));
    if (card) {
      // Somewhere in the middle, never first or last.
      const at = Math.min(deck.length, Math.max(1, Math.floor(deck.length * (0.3 + Math.random() * 0.5))));
      deck.splice(at, 0, card);
    }
  }
  return deck.slice(0, size);
}

const isGem = (m: RawMovie) => (m.vote_average ?? 0) >= 7.2 && (m.vote_count ?? 0) >= 150 && (m.vote_count ?? 0) <= 4000;

/**
 * The Wildcard: a highly rated but lesser-known film that fits your taste, from outside the genres you
 * picked (when you picked some), so it's something you'd love but wouldn't have chosen.
 */
async function findWildcard(
  related: RawMovie[],
  wanted: Set<string>,
  maxMinutes: number | null,
  fresh: (f: DeckFilm) => boolean,
): Promise<DeckFilm | null> {
  const outside = (f: DeckFilm) => !wanted.size || !f.genres.some((g) => wanted.has(g));
  let pool = related.filter(isGem).map(fromTmdb).filter((f) => fresh(f) && outside(f));
  if (!pool.length) {
    const without = GENRES.filter((g) => wanted.has(g.name)).map((g) => g.id).join(',');
    const d = await tmdb<{ results?: RawMovie[] }>('/discover/movie', {
      include_adult: 'false',
      sort_by: 'vote_average.desc',
      'vote_count.gte': '200',
      'vote_count.lte': '3000',
      page: String(1 + Math.floor(Math.random() * 5)),
      ...(without ? { without_genres: without } : {}),
      ...(maxMinutes ? { 'with_runtime.lte': String(maxMinutes), 'with_runtime.gte': '60' } : {}),
    });
    pool = (d?.results ?? []).map(fromTmdb).filter((f) => fresh(f));
  }
  const [card] = await withinBudget(shuffle(pool).slice(0, 10), maxMinutes, 1);
  return card ? { ...card, wildcard: true, reason: 'Wildcard' } : null;
}

/** IMDb id for a TMDB film, so the film page (which reads IMDb data) can open it. */
export async function imdbIdFor(film: DeckFilm): Promise<string | null> {
  if (film.imdbID) return film.imdbID;
  if (!film.tmdbId) return null;
  const data = await tmdb<{ imdb_id?: string | null }>(`/movie/${film.tmdbId}/external_ids`);
  return data?.imdb_id || null;
}

/** Each player sees the same films in their own random order, so nobody's picks lean on card order. */
export const shuffledFor = shuffle;

/** A random item from a list (used by "Decide for us"). */
export const drawOne = <T,>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
