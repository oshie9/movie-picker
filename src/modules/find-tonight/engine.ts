import { viewingsOf } from '@/lib/store';
import type { LogEntry } from '@/lib/types';
import { tmdb } from '@/modules/film-core';
import {
  filmKey, filmProfile, recommendFromSeeds, tmdbIdOf, TONES, tonesOf, type FilmProfile, type Recommendation, type SeedInput, type Tone,
} from '@/modules/recs';

import { factsFor, formatRuntime } from './facts';
import { GENRE_IDS, moodById, normGenre, type Mood, type MoodId, type SourceId, type TimeId } from './moods';

/**
 * Find Tonight's picker. Three sources:
 * - Anything: your taste through the recs engine (seeded by films you loved) blended with TMDB's
 *   popular-by-mood pool, scored on mood (genres + the engine's tone tags), runtime fit, taste and quality.
 * - Watchlist (roulette): your watchlist films, weighted by mood and runtime fit, drawn at random by weight.
 * - Rewatch: films you rated 4★+ or hearted, weighted the same way and by how long since you saw them.
 * Everything is TMDB only and cached (profiles 30 days, facts and pools a day). Results are kept for the
 * app session per question, so asking again is instant. If the engine fails, the mood pool alone answers.
 */
export type Query = { mood: MoodId | null; time: TimeId; source: SourceId };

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

export type Outcome = { picks: Pick[]; empty?: 'watchlist' | 'rewatch' };

const TMDB_IMG = 'https://image.tmdb.org/t/p';
/** The engine gets this long; after that the mood pool answers alone. */
const ENGINE_PATIENCE_MS = 7000;
const RESULTS = 9;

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

export function timeFit(time: TimeId, runtime: number | null): number {
  if (time === 'any') return 1;
  if (!runtime) return 0.55;
  if (time === 'short') return runtime <= 92 ? 1 : runtime <= 100 ? 0.55 : runtime <= 110 ? 0.2 : 0;
  if (runtime < 75) return 0.7;
  return runtime <= 135 ? 1 : runtime <= 150 ? 0.45 : 0.1;
}

const quality = (vote: number) => Math.max(0, Math.min(1, (vote - 6) / 2.4));

/** The mood tone this film carries, as the engine words it ("gripping tension"). */
function toneLabel(mood: Mood | null, tones: Set<Tone> | null) {
  const t = mood?.tones.find((x) => tones?.has(x));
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

/** Popular, well-liked films for a mood and a time. Pages 1-2 plus one at random, so it isn't the same list every night. */
export async function moodPool(mood: Mood | null, time: TimeId): Promise<PoolFilm[]> {
  const base: Record<string, string> = { sort_by: 'popularity.desc', include_adult: 'false', 'with_runtime.gte': '70' };
  if (mood) {
    base.with_genres = mood.genres.slice(0, 4).map((g) => GENRE_IDS[g]).join('|');
    base.without_genres = [...mood.avoid, 'Documentary'].map((g) => GENRE_IDS[g]).filter(Boolean).join(',');
  }
  const strict = { ...base, 'vote_count.gte': '400', 'vote_average.gte': '6.5' } as Record<string, string>;
  if (time === 'short') strict['with_runtime.lte'] = '96';
  if (time === 'two') strict['with_runtime.lte'] = '140';
  const extra = 3 + Math.floor(Math.random() * 4);
  const pages = await Promise.all([1, 2, extra].map((p) => discoverPage(strict, p).catch(() => [] as PoolFilm[])));
  let films = pages.flat();
  if (films.length < 8) {
    // Too narrow (a short epic is rare): relax the bar, keep the mood.
    const loose = { ...base, 'vote_count.gte': '120' };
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

type Candidate = PoolFilm & { taste: number; tasteReason: string | null; overview?: string };

async function fromAnything(q: Query, entries: LogEntry[]): Promise<Outcome> {
  const mood = moodById(q.mood);
  const watched = new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year)));
  const onWatchlist = new Set(entries.filter((e) => e.status === 'watchlist').map((e) => filmKey(e.title, e.year)));
  const seeds = seedsFrom(entries);

  const [recs, pool] = await Promise.all([
    seeds.length
      ? withTimeout(recommendFromSeeds(seeds, { limit: 40, depth: 40, exclude: { keys: watched } }), ENGINE_PATIENCE_MS, [] as Recommendation[])
      : Promise.resolve([] as Recommendation[]),
    moodPool(mood, q.time).catch(() => [] as PoolFilm[]),
  ]);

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
  const all = [...byId.values()].filter((c) => !watched.has(filmKey(c.title, c.year)));

  // Cheap first pass on genres alone, then tones and runtime for the best 18.
  const shortlist = all
    .map((c) => ({ c, pre: moodFit(mood, c.genres, null) * 0.5 + c.taste * 0.3 + quality(c.voteAverage) * 0.2 }))
    .sort((a, b) => b.pre - a.pre)
    .slice(0, 18)
    .map((x) => x.c);
  const ids = shortlist.map((c) => c.tmdbId);
  const [profiles, facts] = await Promise.all([
    Promise.all(ids.map((id) => filmProfile(id).catch(() => null))),
    factsFor(ids),
  ]);

  const scored: Pick[] = shortlist.map((c, i) => {
    const profile = profiles[i];
    const tones = profile ? tonesOf(profile.keywords) : null;
    const f = facts.get(c.tmdbId) ?? null;
    const mf = moodFit(mood, c.genres, tones);
    const tf = timeFit(q.time, f?.runtime ?? null);
    const score = tf === 0 ? 0 : 0.42 * mf + 0.2 * tf + 0.25 * c.taste + 0.13 * quality(c.voteAverage);
    const tone = toneLabel(mood, tones);
    const parts: string[] = [];
    if (onWatchlist.has(filmKey(c.title, c.year))) parts.push('On your watchlist');
    if (c.tasteReason) parts.push(c.tasteReason);
    if (tone) parts.push(parts.length ? tone : cap(tone));
    if (parts.length < 2) parts.push(parts.length ? `${stars(c.voteAverage)} on TMDB` : `${mood?.phrase ?? 'Loved by audiences'} · ${stars(c.voteAverage)}`);
    return {
      tmdbId: c.tmdbId, imdbID: null, title: c.title, year: c.year, poster: c.poster, backdrop: c.backdrop, genres: c.genres,
      runtime: f?.runtime ?? null, logline: f?.logline ?? null, why: parts.slice(0, 2).join(' · '), score,
    };
  }).filter((p) => p.score > 0);

  // Best first, with a little chance so two nights in a row aren't identical.
  const picks = scored
    .map((p) => ({ p, k: p.score + Math.random() * 0.08 }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.p)
    .slice(0, RESULTS);
  return { picks };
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

async function fromWatchlist(q: Query, entries: LogEntry[]): Promise<Outcome> {
  const mood = moodById(q.mood);
  const watched = new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year)));
  const list = entries.filter((e) => e.status === 'watchlist' && !watched.has(filmKey(e.title, e.year)));
  if (!list.length) return { picks: [], empty: 'watchlist' };

  // Genres and runtime are on the phone already; tones need the profile, so only for the likeliest 24.
  const pre = list
    .map((e) => ({ e, s: moodFit(mood, e.genres, null) * 0.6 + timeFit(q.time, e.runtimeMinutes) * 0.4 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 24)
    .map((x) => x.e);
  const cands = await profilesOf(pre);

  const scored = cands.flatMap((c) => {
    const tones = c.profile ? tonesOf(c.profile.keywords) : null;
    const genres = c.e.genres.length ? c.e.genres : c.profile?.genres ?? [];
    const mf = moodFit(mood, genres, tones);
    const tf = timeFit(q.time, c.e.runtimeMinutes);
    const score = 0.55 * mf + 0.35 * tf + 0.1 * quality(c.profile?.voteAverage ?? 6.5);
    const tone = toneLabel(mood, tones);
    const d = new Date(c.e.updatedAt);
    const since = Number.isNaN(d.getTime()) ? null : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    const fits = q.time !== 'any' && tf >= 1 && c.e.runtimeMinutes ? `fits in ${formatRuntime(c.e.runtimeMinutes)}` : null;
    const why = [since ? `On your watchlist since ${since}` : 'From your watchlist', tone ?? fits].filter(Boolean).join(' · ');
    const p = logPick(c, score, why);
    return p ? [p] : [];
  });
  // Roulette: a good fit is far likelier to come up, but anything can.
  return { picks: roulette(scored, (p) => Math.pow(0.05 + p.score, 3)).slice(0, RESULTS) };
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

async function fromRewatch(q: Query, entries: LogEntry[]): Promise<Outcome> {
  const mood = moodById(q.mood);
  const loved = entries.filter((e) => e.status === 'watched' && (e.favorite || (e.rating ?? 0) >= 4));
  if (!loved.length) return { picks: [], empty: 'rewatch' };
  const pre = loved
    .map((e) => ({ e, s: moodFit(mood, e.genres, null) * 0.6 + timeFit(q.time, e.runtimeMinutes) * 0.4 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 24)
    .map((x) => x.e);
  const cands = await profilesOf(pre);
  const scored = cands.flatMap((c) => {
    const tones = c.profile ? tonesOf(c.profile.keywords) : null;
    const mf = moodFit(mood, c.e.genres.length ? c.e.genres : c.profile?.genres ?? [], tones);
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
  return { picks: roulette(scored, (p) => Math.pow(0.05 + p.score, 3)).slice(0, RESULTS) };
}

// ---------- Entry point ----------

const runs = new Map<string, Promise<Outcome>>();

/** Picks for a question. A failed or empty run is never kept. */
export function findTonight(q: Query, entries: LogEntry[]): Promise<Outcome> {
  const logSig = `${entries.length}:${entries.reduce((m, e) => (e.updatedAt > m ? e.updatedAt : m), '')}`;
  const key = `${q.mood}|${q.time}|${q.source}|${logSig}`;
  const known = runs.get(key);
  if (known) return known;
  const run = (q.source === 'watchlist' ? fromWatchlist(q, entries) : q.source === 'rewatch' ? fromRewatch(q, entries) : fromAnything(q, entries))
    .then((o) => {
      if (!o.picks.length) runs.delete(key);
      return o;
    }, (e) => {
      runs.delete(key);
      throw e;
    });
  // Watchlist and rewatch are roulettes: a fresh draw every time. Anything is kept for the session.
  if (q.source === 'anything') runs.set(key, run);
  return run;
}

/** Surprise me: one of the remaining picks, chosen at random but weighted by score. */
export function surprisePick(picks: Pick[]): number {
  if (picks.length <= 1) return 0;
  const w = picks.map((p) => Math.pow(0.05 + p.score, 2));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
  return picks.length - 1;
}
