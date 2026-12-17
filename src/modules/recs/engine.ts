import {
  filmKey, isUnrelatedSequel, kindMismatch, match, passesQuality, qualityPoints, reasonFor, type Match,
} from './score';
import { directedBy, hasTmdbKey, profileOf, tmdbIdOf } from './tmdb';
import type { FilmProfile, RecFilm, Recommendation, RecOptions, SeedInput } from './types';

/**
 * The shared recommendation engine. Give it one or more seed films (with weights), get back films
 * ranked by how well they match, each with a one-line human reason.
 *
 * Steps:
 * 1. Load each seed's profile (one cached TMDB call each: details, director, cast, keywords, TMDB's
 *    "recommendations" and "similar" lists). The top seeds' directors add their other films.
 * 2. Pool every candidate, drop seen/hidden films, obscure or poorly rated ones, documentaries for
 *    fiction seeds, and sequels to unrelated films.
 * 3. Rank the pool on cheap signals, then load full profiles for the best `depth` candidates only
 *    (cached 30 days, at most 6 requests at once) and score them properly (see score.ts).
 * 4. Several seeds blend: each adds its weight times the match, disliked seeds subtract, and films that
 *    several seeds point to get a bonus, so "loved by more of your films" wins.
 * Results are kept for the app session per seed set, so two sections asking the same thing share one run.
 * A failed run is never kept.
 */

type Seed = { profile: FilmProfile; weight: number; verb: 'loved' | 'liked'; title: string };

const runs = new Map<string, Promise<Recommendation[]>>();

const DIRECTOR_SEEDS = 3;
/** A seed "points to" a film when the match is at least this strong. */
const STRONG = 3;

async function loadSeeds(input: SeedInput[]): Promise<Seed[]> {
  const loaded = await Promise.all(input.map(async (s) => {
    const id = s.tmdbId ?? (s.imdbID ? await tmdbIdOf(s.imdbID) : null);
    const profile = id ? await profileOf(id) : null;
    return profile ? { profile, weight: s.weight ?? 1, verb: s.verb ?? 'loved', title: s.title || profile.title } : null;
  }));
  return loaded.filter((s): s is Seed => !!s && s.weight !== 0);
}

const excludeKey = (o: RecOptions) => {
  const ids = [...(o.exclude?.tmdbIds ?? [])].sort().join(',');
  const keys = [...(o.exclude?.keys ?? [])].sort().join(',');
  let h = 2166136261;
  for (const ch of ids + '#' + keys) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
};

/** Ranked recommendations for one or more seed films. Returns [] when TMDB can't be reached. */
export function recommendFromSeeds(seeds: SeedInput[], opts: RecOptions = {}): Promise<Recommendation[]> {
  if (!hasTmdbKey() || !seeds.length) return Promise.resolve([]);
  const limit = opts.limit ?? 20;
  const depth = Math.min(48, opts.depth ?? limit * 2);
  const key = [seeds.map((s) => `${s.tmdbId ?? s.imdbID}:${(s.weight ?? 1).toFixed(2)}`).join('|'), limit, depth, excludeKey(opts)].join('/');
  const known = runs.get(key);
  if (known) return known;
  const run = rank(seeds, { ...opts, limit, depth }).then((list) => {
    if (!list.length) runs.delete(key); // never keep an empty (likely failed) run
    return list;
  }, () => {
    runs.delete(key);
    return [] as Recommendation[];
  });
  runs.set(key, run);
  return run;
}

/**
 * Blends several seed films into one list (for the Taste Seeds picker). Films pointed to by several
 * seeds rank higher. Seeds without a weight count equally.
 */
export function blendSeeds(seeds: SeedInput[], opts: RecOptions = {}): Promise<Recommendation[]> {
  return recommendFromSeeds(seeds, { limit: 30, depth: 48, ...opts });
}

/** "More Like This" for one film. */
export function moreLikeThis(film: { tmdbId?: number | null; imdbID?: string | null; title?: string }, opts: RecOptions = {}): Promise<Recommendation[]> {
  return recommendFromSeeds([{ tmdbId: film.tmdbId, imdbID: film.imdbID, title: film.title ?? '', weight: 1 }], { limit: 20, depth: 30, ...opts });
}

type Candidate = { film: RecFilm; byDirector: Set<number> };

async function rank(input: SeedInput[], opts: Required<Pick<RecOptions, 'limit' | 'depth'>> & RecOptions): Promise<Recommendation[]> {
  const seeds = await loadSeeds(input);
  const likes = seeds.map((s, i) => ({ s, i })).filter(({ s }) => s.weight > 0);
  if (!likes.length) return [];
  const seedIds = new Set(seeds.map((s) => s.profile.tmdbId));
  const exIds = opts.exclude?.tmdbIds;
  const exKeys = opts.exclude?.keys;
  const excluded = (f: RecFilm) => seedIds.has(f.tmdbId) || !!exIds?.has(f.tmdbId) || !!exKeys?.has(filmKey(f.title, f.year));

  // 1. The pool: TMDB's lists for every liked seed, plus the top seeds' directors' other films.
  const pool = new Map<number, Candidate>();
  const add = (film: RecFilm, directorOf?: number) => {
    const c = pool.get(film.tmdbId) ?? { film, byDirector: new Set<number>() };
    if (directorOf != null) c.byDirector.add(directorOf);
    pool.set(film.tmdbId, c);
  };
  for (const { s } of likes) [...s.profile.recs, ...s.profile.similar].forEach((f) => add(f));
  const topLikes = [...likes].sort((a, b) => b.s.weight - a.s.weight).slice(0, DIRECTOR_SEEDS);
  const directorFilms = await Promise.all(topLikes.map(async ({ s, i }) => {
    const d = s.profile.directors[0];
    return { i, films: d ? (await directedBy(d.id)) ?? [] : [] };
  }));
  for (const { i, films } of directorFilms) films.forEach((f) => add(f, i));

  // 2. Drop what never belongs.
  const candidates = [...pool.values()].filter(({ film }) =>
    !excluded(film) && passesQuality(film)
    && likes.some(({ s }) => !kindMismatch(film, s.profile) && !isUnrelatedSequel(film, null, s.profile)));

  // 3. Cheap ranking, then full profiles for the best few.
  const cheap = candidates
    .map((c) => ({ c, score: likes.reduce((sum, { s, i }) => sum + s.weight * Math.max(0, match(c.film, null, s.profile, c.byDirector.has(i)).total), 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.depth);
  const profiles = await Promise.all(cheap.map(({ c }) => profileOf(c.film.tmdbId)));

  // 4. Full score and blend.
  const scored: Recommendation[] = [];
  cheap.forEach(({ c }, n) => {
    const prof = profiles[n];
    const film = prof ? { ...c.film, ...pick(prof) } : c.film;
    let sum = 0;
    let best: { m: Match; seed: Seed; points: number } | null = null;
    const strong: { seed: Seed; points: number }[] = [];
    seeds.forEach((seed, i) => {
      const m = match(film, prof, seed.profile, c.byDirector.has(i));
      if (seed.weight < 0) {
        sum += seed.weight * Math.max(0, m.total - STRONG + 1); // only close matches to a film you disliked count against
        return;
      }
      if (isUnrelatedSequel(film, prof, seed.profile) || kindMismatch(film, seed.profile)) return;
      const points = seed.weight * Math.max(0, m.total);
      sum += points;
      if (m.total >= STRONG) strong.push({ seed, points });
      if (!best || points > best.points) best = { m, seed, points };
    });
    if (!best || sum <= 0) return;
    const b = best as { m: Match; seed: Seed; points: number };
    const agree = strong.length;
    const score = sum * (agree > 1 ? 1 + 0.3 * Math.min(4, agree - 1) : 1) + qualityPoints(film);
    strong.sort((x, y) => y.points - x.points);
    const { reason, short } = reasonFor(b.m);
    const lead = strong[0]?.seed ?? b.seed;
    const tasteReason = strong.length >= 2
      ? `Because you ${lead.verb} ${lead.title} and ${strong[1].seed.title}`
      : b.m.sharedDirector ? `From the director of ${b.seed.title}` : `Because you ${b.seed.verb} ${b.seed.title}`;
    const because = (strong.length ? strong.map((x) => x.seed) : [b.seed]).map((s) => ({ tmdbId: s.profile.tmdbId, title: s.title }));
    scored.push({ ...film, score, reason, shortReason: short, tasteReason, because, parts: { ...b.m.parts, quality: qualityPoints(film) } });
  });

  // No more than two films from the same franchise.
  scored.sort((a, b) => b.score - a.score);
  const perCollection = new Map<number, number>();
  const collectionOf = new Map(profiles.filter((p): p is FilmProfile => !!p).map((p) => [p.tmdbId, p.collection]));
  return scored.filter((r) => {
    const col = collectionOf.get(r.tmdbId);
    if (col == null) return true;
    const n = (perCollection.get(col) ?? 0) + 1;
    perCollection.set(col, n);
    return n <= 2;
  }).slice(0, opts.limit);
}

/** The plain film fields from a profile (fresher than the list copy). */
const pick = (p: FilmProfile): RecFilm => ({
  tmdbId: p.tmdbId, title: p.title, year: p.year, poster: p.poster, posterPath: p.posterPath, backdrop: p.backdrop,
  genres: p.genres, overview: p.overview, voteAverage: p.voteAverage, voteCount: p.voteCount,
});
