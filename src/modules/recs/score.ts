import { GENERIC_KEYWORDS, isToneKeyword, TONES, tonesOf, type Tone } from './tones';
import type { FilmProfile, RecFilm, ScoreParts } from './types';

/**
 * The scoring, as pure functions (no network), so it is easy to reason about and to test.
 *
 * In plain words, a candidate earns points against each seed film:
 * - Keywords and director weigh most (up to ~3 points each): sharing a director, or several specific
 *   keywords ("artificial intelligence", "time loop"), is the strongest sign two films belong together.
 * - Cast next (up to 1.6): the same lead actors.
 * - Then genres (up to 1.2, minus points when one is animated or a family film and the other isn't),
 *   era (up to 0.7 for films of the same years) and tone (up to 1.2 for the same mood keywords).
 * - TMDB's own "people who liked this also liked" position adds up to 1.4, "similar" up to 0.6.
 * - A small nudge for well-rated, widely seen films.
 * Obscure or poorly rated films and sequels to other films are dropped before scoring.
 */

export const WEIGHTS = { director: 3, keywords: 3.2, cast: 1.6, genres: 1.2, era: 0.7, tone: 1.2, tmdbRec: 1.4, tmdbSimilar: 0.6 };

/** Title + year, to spot films you've logged when we only know a TMDB id for the candidate. Same as Home's. */
export const filmKey = (title: string, year: string) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '')}|${year.slice(0, 4)}`;

/** Drops obscure and poorly rated films. Brand-new films need fewer votes. */
export function passesQuality(f: RecFilm, thisYear = new Date().getFullYear()): boolean {
  if (!f.poster || !f.year) return false;
  const age = thisYear - Number(f.year);
  return f.voteAverage >= 5.9 && f.voteCount >= (age <= 1 ? 40 : 150);
}

const SEQUEL = /(?:\s|^)(?:2|3|4|5|6|ii|iii|iv|v|vi)(?:\s*[:\-–]|$)|\bpart\s+(?:two|three|four|ii|iii|iv|\d)\b|\bchapter\s+(?:\d|two|three|four)\b|\breturns\b|\breloaded\b|\bresurrection\b/i;
const base = (title: string) => title.toLowerCase().split(/[:\-–]/)[0].replace(/\b(?:2|3|4|5|6|ii|iii|iv|v|vi|part.*|chapter.*|returns|reloaded|resurrection)\b/g, '').replace(/[^a-z0-9]+/g, '');

/** A sequel (or later chapter) of some other film than the seed: "you liked Arrival" should not bring "Saw III". */
export function isUnrelatedSequel(c: RecFilm, cProfile: FilmProfile | null, seed: FilmProfile): boolean {
  if (cProfile && seed.collection && cProfile.collection === seed.collection) return false;
  const looks = SEQUEL.test(c.title) || !!cProfile?.keywords.some((k) => k.name === 'sequel');
  if (!looks) return false;
  const a = base(c.title);
  const b = base(seed.title);
  return !(a && b && (a.startsWith(b) || b.startsWith(a)));
}

/** Documentaries and TV films only come up for seeds that are one. */
export function kindMismatch(c: RecFilm, seed: RecFilm): boolean {
  for (const g of ['Documentary', 'TV Movie']) if (c.genres.includes(g) !== seed.genres.includes(g)) return true;
  return false;
}

function genrePoints(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  const shared = [...A].filter((g) => B.has(g)).length;
  const union = new Set([...a, ...b]).size || 1;
  let p = (shared / union) * WEIGHTS.genres;
  // Cartoons for live action (or family films for grown-up ones) feel wrong even when genres overlap.
  for (const g of ['Animation', 'Family']) if (A.has(g) !== B.has(g)) p -= 1.2;
  if (!shared && A.size && B.size) p -= 0.8;
  return p;
}

function eraPoints(a: string, b: string): number {
  const ya = Number(a.slice(0, 4));
  const yb = Number(b.slice(0, 4));
  if (!ya || !yb) return 0;
  const d = Math.abs(ya - yb);
  return d <= 4 ? WEIGHTS.era : d <= 10 ? 0.5 : d <= 20 ? 0.25 : d > 30 ? -0.2 : 0;
}

/** Where the candidate sits in the seed's TMDB lists (collaborative signal). */
function tmdbPoints(cId: number, seed: FilmProfile, cProfile: FilmProfile | null): number {
  const r = seed.recs.findIndex((f) => f.tmdbId === cId);
  const s = seed.similar.findIndex((f) => f.tmdbId === cId);
  let p = 0;
  if (r >= 0) p += WEIGHTS.tmdbRec / (1 + r / 5);
  if (s >= 0) p += WEIGHTS.tmdbSimilar / (1 + s / 5);
  // TMDB also lists the seed under the candidate: the link goes both ways.
  if (cProfile?.recs.some((f) => f.tmdbId === seed.tmdbId)) p += 0.5;
  return p;
}

export function qualityPoints(f: RecFilm): number {
  const rating = Math.max(-0.4, Math.min(0.6, (f.voteAverage - 6.8) * 0.35));
  return rating + Math.min(0.4, Math.log10(Math.max(1, f.voteCount)) / 10);
}

export type Match = {
  total: number;
  parts: ScoreParts;
  /** Best specific shared keyword, for the reason line. */
  keyword: string | null;
  actor: string | null;
  tone: Tone | null;
  sharedDirector: boolean;
};

const keywordWeight = (name: string) => (GENERIC_KEYWORDS.has(name.toLowerCase()) ? 0.3 : isToneKeyword(name) ? 0.5 : 1);

/**
 * How well a candidate matches one seed. Without the candidate's profile (not fetched yet) only the
 * cheap signals count: TMDB position, genres, era, and whether it's in the seed director's films.
 */
export function match(c: RecFilm, cProfile: FilmProfile | null, seed: FilmProfile, byDirector = false): Match {
  const parts: ScoreParts = { director: 0, keywords: 0, cast: 0, genres: 0, era: 0, tone: 0, tmdb: 0, quality: 0 };
  let keyword: string | null = null;
  let actor: string | null = null;
  let tone: Tone | null = null;
  const dirIds = new Set(seed.directors.map((d) => d.id));
  const sharedDirector = cProfile ? cProfile.directors.some((d) => dirIds.has(d.id)) : byDirector;
  if (sharedDirector) parts.director = WEIGHTS.director;

  if (cProfile) {
    const seedKw = new Map(seed.keywords.map((k) => [k.id, k.name]));
    let w = 0;
    for (const k of cProfile.keywords) {
      if (!seedKw.has(k.id)) continue;
      const kw = keywordWeight(k.name);
      w += kw;
      if (kw === 1 && !keyword) keyword = k.name;
    }
    parts.keywords = WEIGHTS.keywords * (1 - Math.exp(-w / 2.2));

    const seedCast = new Set(seed.cast.map((p) => p.id));
    const sharedCast = cProfile.cast.filter((p) => seedCast.has(p.id));
    parts.cast = Math.min(WEIGHTS.cast, 0.9 * sharedCast.length);
    actor = sharedCast[0]?.name ?? null;

    const seedTones = tonesOf(seed.keywords);
    const shared = [...tonesOf(cProfile.keywords)].filter((t) => seedTones.has(t));
    parts.tone = Math.min(WEIGHTS.tone, 0.6 * shared.length);
    tone = shared[0] ?? null;
  }
  parts.genres = genrePoints(c.genres, seed.genres);
  parts.era = eraPoints(c.year, seed.year);
  parts.tmdb = tmdbPoints(c.tmdbId, seed, cProfile);
  const total = parts.director + parts.keywords + parts.cast + parts.genres + parts.era + parts.tone + parts.tmdb;
  return { total, parts, keyword, actor, tone, sharedDirector };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Same director, slow-burn tone". Ordered by which part earned the most. */
export function reasonFor(m: Match): { reason: string; short: string } {
  const bits: { text: string; points: number }[] = [];
  if (m.sharedDirector) bits.push({ text: 'same director', points: m.parts.director });
  if (m.keyword && m.parts.keywords >= 0.9) bits.push({ text: `also about ${m.keyword.toLowerCase()}`, points: m.parts.keywords });
  if (m.actor) bits.push({ text: `also stars ${m.actor}`, points: m.parts.cast + 0.2 });
  if (m.tone) bits.push({ text: TONES[m.tone].label, points: m.parts.tone + 0.3 });
  bits.sort((a, b) => b.points - a.points);
  if (!bits.length) {
    const text = m.parts.era >= WEIGHTS.era && m.parts.genres > 0.4 ? 'same era and feel' : 'a similar feel';
    return { reason: cap(text), short: cap(text) };
  }
  return { reason: cap(bits.slice(0, 2).map((b) => b.text).join(', ')), short: cap(bits[0].text) };
}
