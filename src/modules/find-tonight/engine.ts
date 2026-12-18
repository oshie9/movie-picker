import { viewingsOf } from '@/lib/store';
import type { LogEntry } from '@/lib/types';
import { tmdb } from '@/modules/film-core';
import {
  filmKey, filmProfile, recommendFromSeeds, tmdbIdOf, TONES, tonesOf, type FilmProfile, type Recommendation, type SeedInput, type Tone,
} from '@/modules/recs';

import { factsFor, formatRuntime } from './facts';
import { GENRE_IDS, moodsByIds, normGenre, relaxFor, type Mood, type MoodId, type SourceId, type TimeId } from './moods';

/**
 * The Discovery Queue's picker: an endless, ranked queue of films for up to two moods, served in
 * small batches so the deck never waits. Three sources:
 * - Anything: your taste through the recs engine (seeded by films you loved) blended with TMDB's
 *   popular-by-mood pool, scored on mood (genres + the engine's tone tags), runtime fit, taste and quality.
 *   Only the next few films get the costly read (keywords for tone, runtime); more pool pages are
 *   fetched when the queue runs low.
 * - Watchlist: your watchlist films, weighted by mood and runtime fit, in weighted-random order.
 * - Rewatch: films you rated 4★+ or hearted, weighted the same way and by how long since you saw them.
 * Everything is TMDB only and cached (profiles 30 days, facts and pools a day). If the engine is slow
 * or fails, the mood pool alone answers.
 */
export type Query = { moods: MoodId[]; time: TimeId; source: SourceId };

export type Pick = {
  tmdbId: number;
  imdbID: string | null;
  title: string;
  year: string;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  runtime: number | null;
  logline: string | null;
  /** One line: why this film, tonight. */
  why: string;
  score: number;
};

export type Batch = { picks: Pick[]; empty?: 'watchlist' | 'rewatch'; done: boolean };

/** A running queue: ask for the next few films; `skip` holds films already swiped (shared with the screen). */
export type QueueSource = { next: (n: number) => Promise<Batch> };

const TMDB_IMG = 'https://image.tmdb.org/t/p';
/** The engine gets this long; after that the mood pool answers alone. */
const ENGINE_PATIENCE_MS = 7000;
/** How many log films get the close read for Watchlist and Rewatch. */
const LOG_LIMIT = 40;

// ---------- Fits (0 to 1) ----------

export function moodFit(mood: Mood | null, genres: string[], tones: Set<Tone> | null): number {
  if (!mood) return 0.7;
  const gs = genres.map(normGenre);
  const hits = mood.genres.filter((g) => gs.includes(g));
  let fit = hits.length ? 0.5 + (hits[0] === mood.genres[0] ? 0.1 : 0) + 0.08 * Math.min(2, hits.length - 1) : 0.12;
  if (mood.avoid.some((g) => gs.includes(g))) fit -= 0.4;
  if (tones) {
    const match = mood.tones.filter((t) => tones.has(t)).length;
    if (match) fit += 0.28 + 0.08 * Math.min(1, match - 1);
    else if (mood.clash.some((t) => tones.has(t))) fit -= 0.2;
  }
  return Math.max(0, Math.min(1, fit));
}

/** Two moods: each scored with the other's needs relaxed, averaged, plus a nudge for films that carry both. */
export function blendFit(moods: Mood[], genres: string[], tones: Set<Tone> | null): number {
  if (moods.length < 2) return moodFit(moods[0] ?? null, genres, tones);
  const [a, b] = moods;
  const fa = moodFit(relaxFor(a, b), genres, tones);
  const fb = moodFit(relaxFor(b, a), genres, tones);
  return Math.min(1, 0.45 * (fa + fb) + 0.2 * Math.min(fa, fb));
}

export function timeFit(time: TimeId, runtime: number | null): number {
  if (time === 'any') return 1;
  if (!runtime) return 0.55;
  if (time === 'short') return runtime <= 92 ? 1 : runtime <= 100 ? 0.55 : runtime <= 110 ? 0.2 : 0;
  if (runtime < 75) return 0.7;
  return runtime <= 135 ? 1 : runtime <= 150 ? 0.45 : 0.1;
}

const quality = (vote: number) => Math.max(0, Math.min(1, (vote - 6) / 2.4));

/** The mood tone this film carries, as the engine words it ("gripping tension"). */
function toneLabel(moods: Mood[], tones: Set<Tone> | null) {
  const t = moods.flatMap((m) => m.tones).find((x) => tones?.has(x));
  return t ? TONES[t].label : null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const stars = (v: number) => `★ ${v.toFixed(1)}`;

/** Order by weight, at random: heavier films come first more often (a weighted roulette). */
function roulette<T>(items: T[], weight: (t: T) => number): T[] {
  return items
    .map((t) => ({ t, k: Math.pow(Math.random(), 1 / Math.max(1e-4, weight(t))) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.t);
}

const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T) =>
  Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

// ---------- TMDB mood pool (also the fallback) ----------

type PoolFilm = { tmdbId: number; title: string; year: string; poster: string | null; backdrop: string | null; genres: string[]; voteAverage: number; voteCount: number };
type RawMovie = { id: number; title?: string; release_date?: string; poster_path?: string | null; backdrop_path?: string | null; genre_ids?: number[]; vote_average?: number; vote_count?: number; adult?: boolean };
const GENRE_NAMES = Object.fromEntries(Object.entries(GENRE_IDS).map(([n, id]) => [id, n])) as Record<number, string>;

const toPool = (m: RawMovie): PoolFilm => ({
  tmdbId: m.id, title: m.title ?? '', year: m.release_date?.slice(0, 4) ?? '',
  poster: m.poster_path ? `${TMDB_IMG}/w500${m.poster_path}` : null,
  backdrop: m.backdrop_path ? `${TMDB_IMG}/w1280${m.backdrop_path}` : null,
  genres: (m.genre_ids ?? []).map((id) => GENRE_NAMES[id]).filter(Boolean),
  voteAverage: m.vote_average ?? 0, voteCount: m.vote_count ?? 0,
});

async function discoverPage(params: Record<string, string>, page: number) {
  const r = await tmdb<{ results?: RawMovie[] }>('/discover/movie', { ...params, page: String(page) });
  return (r?.results ?? []).filter((m) => !m.adult && !!m.poster_path).map(toPool);
}

/** Discover params for the moods and time: any of their genres, none that all of them avoid. */
function poolParams(moods: Mood[], time: TimeId, strict: boolean): Record<string, string> {
  const base: Record<string, string> = { sort_by: 'popularity.desc', include_adult: 'false', 'with_runtime.gte': '70' };
  if (moods.length) {
    const take = moods.length > 1 ? 3 : 4;
    base.with_genres = [...new Set(moods.flatMap((m) => m.genres.slice(0, take)))].map((g) => GENRE_IDS[g]).filter(Boolean).join('|');
    const relaxed = moods.map((m, i) => relaxFor(m, moods[1 - i] ?? null));
    const avoid = relaxed[0].avoid.filter((g) => relaxed.every((m) => m.avoid.includes(g)));
    base.without_genres = [...avoid, 'Documentary'].map((g) => GENRE_IDS[g]).filter(Boolean).join(',');
  }
  if (!strict) return { ...base, 'vote_count.gte': '120' };
  const p: Record<string, string> = { ...base, 'vote_count.gte': '400', 'vote_average.gte': '6.5' };
  if (time === 'short') p['with_runtime.lte'] = '96';
  if (time === 'two') p['with_runtime.lte'] = '140';
  return p;
}

/** Popular, well-liked films for the moods and a time, from the given discover pages. Relaxes the bar when too narrow. */
export async function moodPool(moods: Mood[], time: TimeId, pages: number[], loosen = true): Promise<PoolFilm[]> {
  const strict = poolParams(moods, time, true);
  const got = await Promise.all(pages.map((p) => discoverPage(strict, p).catch(() => [] as PoolFilm[])));
  let films = got.flat();
  if (loosen && films.length < 8) {
    // Too narrow (a short epic is rare): relax the bar, keep the mood.
    const loose = poolParams(moods, time, false);
    films = films.concat(...(await Promise.all([1, 2].map((p) => discoverPage(loose, p).catch(() => [] as PoolFilm[])))));
  }
  const seen = new Set<number>();
  return films.filter((f) => !seen.has(f.tmdbId) && !!seen.add(f.tmdbId));
}

// ---------- Sources ----------

function seedsFrom(entries: LogEntry[]): SeedInput[] {
  return entries
    .filter((e) => e.status === 'watched' && (e.favorite || (e.rating ?? 0) >= 4))
    .sort((a, b) => (Number(b.favorite) - Number(a.favorite)) || ((b.rating ?? 0) - (a.rating ?? 0)) || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 8)
    .map((e) => ({
      imdbID: e.imdbID, title: e.title,
      weight: e.favorite || (e.rating ?? 0) >= 5 ? 3 : (e.rating ?? 0) >= 4.5 ? 2.2 : 1.5,
      verb: (e.favorite || (e.rating ?? 0) >= 4.5 ? 'loved' : 'liked') as 'loved' | 'liked',
    }));
}

type Candidate = PoolFilm & { taste: number; tasteReason: string | null };

/** Recs + first pool pages for a question, kept for the app session (the slow part). */
const starts = new Map<string, Promise<Candidate[]>>();
/** Pool pages already read per question, so "more" never fetches the same page twice. */
const pagesRead = new Map<string, Set<number>>();
const MAX_PAGE = 15;

function startCandidates(key: string, q: Query, entries: LogEntry[]): Promise<Candidate[]> {
  const known = starts.get(key);
  if (known) return known;
  const moods = moodsByIds(q.moods);
  const watched = new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year)));
  const seeds = seedsFrom(entries);
  const first = [1, 2, 3 + Math.floor(Math.random() * 4)];
  pagesRead.set(key, new Set(first));
  const run = Promise.all([
    seeds.length
      ? withTimeout(recommendFromSeeds(seeds, { limit: 40, depth: 40, exclude: { keys: watched } }), ENGINE_PATIENCE_MS, [] as Recommendation[])
      : Promise.resolve([] as Recommendation[]),
    moodPool(moods, q.time, first).catch(() => [] as PoolFilm[]),
  ]).then(([recs, pool]) => {
    const byId = new Map<number, Candidate>();
    const top = recs[0]?.score || 1;
    for (const r of recs) {
      byId.set(r.tmdbId, {
        tmdbId: r.tmdbId, title: r.title, year: r.year, poster: r.posterPath ? `${TMDB_IMG}/w500${r.posterPath}` : r.poster,
        backdrop: r.backdrop, genres: r.genres, voteAverage: r.voteAverage, voteCount: r.voteCount,
        taste: Math.max(0, Math.min(1, r.score / top)), tasteReason: r.tasteReason || null,
      });
    }
    for (const p of pool) {
      const known = byId.get(p.tmdbId);
      if (known) known.taste = Math.min(1, known.taste + 0.15); // in both: the engine and the mood agree
      else byId.set(p.tmdbId, { ...p, taste: 0.3, tasteReason: null });
    }
    const all = [...byId.values()];
    if (!all.length) starts.delete(key);
    return all;
  }, (e) => {
    starts.delete(key);
    throw e;
  });
  starts.set(key, run);
  return run;
}

/** Two more pool pages for a question, or nothing once the pool is spent. */
async function morePool(key: string, q: Query): Promise<Candidate[]> {
  const read = pagesRead.get(key) ?? new Set<number>();
  pagesRead.set(key, read);
  const pages: number[] = [];
  for (let p = 1; p <= MAX_PAGE && pages.length < 2; p++) if (!read.has(p)) pages.push(p);
  if (!pages.length) return [];
  pages.forEach((p) => read.add(p));
  const pool = await moodPool(moodsByIds(q.moods), q.time, pages, false).catch(() => [] as PoolFilm[]);
  return pool.map((p) => ({ ...p, taste: 0.3, tasteReason: null }));
}

function anythingQueue(q: Query, entries: LogEntry[], skip: Set<number>, key: string): QueueSource {
  const moods = moodsByIds(q.moods);
  const known = new Set(entries.map((e) => filmKey(e.title, e.year)));
  const pre = (c: Candidate) => blendFit(moods, c.genres, null) * 0.5 + c.taste * 0.3 + quality(c.voteAverage) * 0.2 + Math.random() * 0.06;
  /** This session's order: best first by the cheap score, a little shuffled so no two nights match. */
  let order: Candidate[] | null = null;
  const used = new Set<number>();
  let spent = false;

  const take = (n: number) => {
    const out: Candidate[] = [];
    for (const c of order!) {
      if (out.length >= n) break;
      if (used.has(c.tmdbId) || skip.has(c.tmdbId)) continue;
      used.add(c.tmdbId);
      out.push(c);
    }
    return out;
  };

  return {
    async next(n) {
      if (!order) {
        const all = await startCandidates(key, q, entries);
        order = all.filter((c) => !known.has(filmKey(c.title, c.year))).map((c) => ({ c, k: pre(c) })).sort((a, b) => b.k - a.k).map((x) => x.c);
      }
      const picks: Pick[] = [];
      // A few rounds at most: each round reads the next films closely, and tops up the pool if it runs dry.
      for (let round = 0; round < 4 && picks.length < n; round++) {
        let batch = take(Math.max(4, Math.ceil((n - picks.length) * 1.4)));
        if (!batch.length && !spent) {
          const extra = await morePool(key, q);
          const have = new Set(order.map((c) => c.tmdbId));
          const fresh = extra.filter((c) => !have.has(c.tmdbId) && !known.has(filmKey(c.title, c.year)));
          if (!extra.length) spent = true;
          order.push(...fresh.map((c) => ({ c, k: pre(c) })).sort((a, b) => b.k - a.k).map((x) => x.c));
          batch = take(Math.max(4, Math.ceil((n - picks.length) * 1.4)));
        }
        if (!batch.length) break;
        picks.push(...(await scoreAnything(batch, moods, q.time)));
      }
      return { picks, done: spent && !picks.length };
    },
  };
}

/** The close read for a few films: tones from keywords, runtime and logline, then the full score. */
async function scoreAnything(batch: Candidate[], moods: Mood[], time: TimeId): Promise<Pick[]> {
  const ids = batch.map((c) => c.tmdbId);
  const [profiles, facts] = await Promise.all([
    Promise.all(ids.map((id) => filmProfile(id).catch(() => null))),
    factsFor(ids),
  ]);
  const label = moods.map((m) => m.label).join(' + ');
  return batch.map((c, i) => {
    const profile = profiles[i];
    const tones = profile ? tonesOf(profile.keywords) : null;
    const f = facts.get(c.tmdbId) ?? null;
    const mf = blendFit(moods, c.genres, tones);
    const tf = timeFit(time, f?.runtime ?? null);
    const score = tf === 0 || (moods.length && mf < 0.15) ? 0 : 0.42 * mf + 0.2 * tf + 0.25 * c.taste + 0.13 * quality(c.voteAverage);
    const tone = toneLabel(moods, tones);
    const parts: string[] = [];
    if (c.tasteReason) parts.push(c.tasteReason);
    if (tone) parts.push(parts.length ? tone : cap(tone));
    if (parts.length < 2) {
      const lead = moods.length === 1 ? moods[0].phrase : moods.length ? label : 'Loved by audiences';
      parts.push(parts.length ? `${stars(c.voteAverage)} on TMDB` : `${lead} · ${stars(c.voteAverage)}`);
    }
    return {
      tmdbId: c.tmdbId, imdbID: null, title: c.title, year: c.year, poster: c.poster, backdrop: c.backdrop, genres: c.genres,
      runtime: f?.runtime ?? null, logline: f?.logline ?? null, why: parts.slice(0, 2).join(' · '), score,
    };
  }).filter((p) => p.score > 0).sort((a, b) => b.score - a.score);
}

type LogCandidate = { e: LogEntry; profile: FilmProfile | null; tmdbId: number | null };

async function profilesOf(list: LogEntry[]): Promise<LogCandidate[]> {
  return Promise.all(list.map(async (e) => {
    const tmdbId = await tmdbIdOf(e.imdbID).catch(() => null);
    const profile = tmdbId ? await filmProfile(tmdbId).catch(() => null) : null;
    return { e, profile, tmdbId };
  }));
}

function logPick(c: LogCandidate, score: number, why: string): Pick | null {
  if (!c.tmdbId) return null;
  const p = c.profile;
  return {
    tmdbId: c.tmdbId, imdbID: c.e.imdbID, title: c.e.title, year: c.e.year,
    poster: p?.posterPath ? `${TMDB_IMG}/w500${p.posterPath}` : c.e.poster,
    backdrop: p?.backdrop ?? c.e.backdrop, genres: c.e.genres.map(normGenre), runtime: c.e.runtimeMinutes,
    logline: null, why, score,
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function fromWatchlist(q: Query, entries: LogEntry[]): Promise<Pick[] | 'empty'> {
  const moods = moodsByIds(q.moods);
  const watched = new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year)));
  const list = entries.filter((e) => e.status === 'watchlist' && !watched.has(filmKey(e.title, e.year)));
  if (!list.length) return 'empty';

  // Genres and runtime are on the phone already; tones need the profile, so only for the likeliest 24.
  const pre = list
    .map((e) => ({ e, s: blendFit(moods, e.genres, null) * 0.6 + timeFit(q.time, e.runtimeMinutes) * 0.4 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, LOG_LIMIT)
    .map((x) => x.e);
  const cands = await profilesOf(pre);

  const scored = cands.flatMap((c) => {
    const tones = c.profile ? tonesOf(c.profile.keywords) : null;
    const genres = c.e.genres.length ? c.e.genres : c.profile?.genres ?? [];
    const mf = blendFit(moods, genres, tones);
    const tf = timeFit(q.time, c.e.runtimeMinutes);
    const score = 0.55 * mf + 0.35 * tf + 0.1 * quality(c.profile?.voteAverage ?? 6.5);
    const tone = toneLabel(moods, tones);
    const d = new Date(c.e.updatedAt);
    const since = Number.isNaN(d.getTime()) ? null : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    const fits = q.time !== 'any' && tf >= 1 && c.e.runtimeMinutes ? `fits in ${formatRuntime(c.e.runtimeMinutes)}` : null;
    const why = [since ? `On your watchlist since ${since}` : 'From your watchlist', tone ?? fits].filter(Boolean).join(' · ');
    const p = logPick(c, score, why);
    return p ? [p] : [];
  });
  // Roulette: a good fit is far likelier to come up, but anything can.
  return roulette(scored, (p) => Math.pow(0.05 + p.score, 3));
}

function sinceText(iso: string | undefined) {
  if (!iso) return null;
  const days = (Date.now() - new Date(iso).getTime()) / 86400000;
  if (!Number.isFinite(days)) return null;
  if (days < 45) return 'seen recently';
  if (days < 365) return `last seen ${Math.round(days / 30)} months ago`;
  const y = Math.round(days / 365);
  return `last seen ${y === 1 ? 'a year' : `${y} years`} ago`;
}

const starText = (r: number) => '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '');

async function fromRewatch(q: Query, entries: LogEntry[]): Promise<Pick[] | 'empty'> {
  const moods = moodsByIds(q.moods);
  const loved = entries.filter((e) => e.status === 'watched' && (e.favorite || (e.rating ?? 0) >= 4));
  if (!loved.length) return 'empty';
  const pre = loved
    .map((e) => ({ e, s: blendFit(moods, e.genres, null) * 0.6 + timeFit(q.time, e.runtimeMinutes) * 0.4 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, LOG_LIMIT)
    .map((x) => x.e);
  const cands = await profilesOf(pre);
  const scored = cands.flatMap((c) => {
    const tones = c.profile ? tonesOf(c.profile.keywords) : null;
    const mf = blendFit(moods, c.e.genres.length ? c.e.genres : c.profile?.genres ?? [], tones);
    const tf = timeFit(q.time, c.e.runtimeMinutes);
    const views = viewingsOf(c.e);
    const last = views[views.length - 1];
    const years = last ? (Date.now() - new Date(last).getTime()) / (365 * 86400000) : 1;
    const rating = c.e.rating ?? (c.e.favorite ? 4.5 : 4);
    const score = 0.45 * mf + 0.25 * tf + 0.15 * Math.min(1, (rating - 3.5) / 1.5) + 0.15 * Math.min(1, Math.max(0, years) / 2);
    const why = [c.e.rating ? `You gave it ${starText(c.e.rating)}` : 'One of your favourites', sinceText(last)].filter(Boolean).join(' · ');
    const p = logPick(c, score, why);
    return p ? [p] : [];
  });
  return roulette(scored, (p) => Math.pow(0.05 + p.score, 3));
}

// ---------- Entry point ----------

/** A queue over a list worked out up front (Watchlist, Rewatch): served in slices, skipping swiped films. */
function logQueue(load: () => Promise<Pick[] | 'empty'>, emptyKind: 'watchlist' | 'rewatch', skip: Set<number>): QueueSource {
  let all: Promise<Pick[] | 'empty'> | null = null;
  let cursor = 0;
  return {
    async next(n) {
      all ??= load();
      const list = await all;
      if (list === 'empty') return { picks: [], empty: emptyKind, done: true };
      const picks: Pick[] = [];
      while (cursor < list.length && picks.length < n) {
        const p = list[cursor++];
        if (!skip.has(p.tmdbId)) picks.push(p);
      }
      return { picks, done: cursor >= list.length && !picks.length };
    },
  };
}

/**
 * Open a queue for a question. `skip` is the screen's set of films already swiped this session, so
 * changing a filter never brings one back. Anything's candidates are kept for the app session per
 * question (by mood, time and log); Watchlist and Rewatch draw afresh every time.
 */
export function openQueue(q: Query, entries: LogEntry[], skip: Set<number>): QueueSource {
  if (q.source === 'watchlist') return logQueue(() => fromWatchlist(q, entries), 'watchlist', skip);
  if (q.source === 'rewatch') return logQueue(() => fromRewatch(q, entries), 'rewatch', skip);
  const logSig = `${entries.length}:${entries.reduce((m, e) => (e.updatedAt > m ? e.updatedAt : m), '')}`;
  return anythingQueue(q, entries, skip, `${[...q.moods].sort().join('+')}|${q.time}|${logSig}`);
}

/** Surprise me: one of the remaining picks, chosen at random but weighted by score. */
export function surprisePick(picks: Pick[]): number {
  if (picks.length <= 1) return 0;
  const w = picks.map((p) => Math.pow(0.05 + p.score, 2));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
  return picks.length - 1;
}
