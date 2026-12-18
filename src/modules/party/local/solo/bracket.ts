import type { Choice, DeckFilm } from '../../swipe-deck';

/**
 * Solo bracket logic, kept pure so it can be saved and resumed with the party session.
 *
 * Seeding ("taste score"): films you double-tap loved come first, then the deck's own order. The deck
 * is built taste-first (your watchlist, then the recs engine's closest matches, then well-loved fill),
 * so its order is already the taste ranking, with no new API calls. More than 16 keepers: the best 16
 * by that score. Each round pairs the best seed with the worst (1 v 8, 2 v 7...). An odd round gives
 * the best seed a bye. Winners are re-sorted by seed before the next round.
 */
export type Bracket = {
  /** Every film in the bracket, by key, best seed first. */
  seeds: string[];
  /** This round's films, best seed first. */
  round: string[];
  /** Films already through to the next round (the bye first, when there is one). */
  through: string[];
  /** Earlier states, newest last, so a mis-tap can be undone. */
  history?: Omit<Bracket, 'history'>[];
};

export const MAX_BRACKET = 16;

const kept = (c: Choice | undefined) => c === 'yes' || c === 'love';

/** Films you kept in the swipe round, best taste first, trimmed to 16. */
export function seedsFor(deck: DeckFilm[], choices: Record<string, Choice>): string[] {
  return deck
    .map((f, i) => ({ key: f.key, score: (choices[f.key] === 'love' ? 1000 : 0) - i }))
    .filter(({ key }) => kept(choices[key]))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_BRACKET)
    .map(({ key }) => key);
}

function startRound(round: string[], seeds: string[], history: Bracket['history']): Bracket {
  return { seeds, round, through: round.length % 2 ? [round[0]] : [], history };
}

export function newBracket(seeds: string[]): Bracket {
  return startRound(seeds, seeds, []);
}

/** The round's head-to-heads, best seed on the left. */
export function pairsOf(round: string[]): [string, string][] {
  const rest = round.length % 2 ? round.slice(1) : round;
  const out: [string, string][] = [];
  for (let i = 0; i < rest.length / 2; i++) out.push([rest[i], rest[rest.length - 1 - i]]);
  return out;
}

export const byeOf = (b: Bracket) => (b.round.length % 2 ? b.round[0] : null);

/** The match being played now, or null once there's a champion. */
export function currentMatch(b: Bracket) {
  if (b.round.length < 2) return null;
  const pairs = pairsOf(b.round);
  const index = b.through.length - (byeOf(b) ? 1 : 0);
  const pair = pairs[index];
  return pair ? { pair, index, total: pairs.length } : null;
}

export const championOf = (b: Bracket) => (b.round.length === 1 ? b.round[0] : null);

/** Sends `key` through; starts the next round when this one is done. */
export function advance(b: Bracket, key: string): Bracket {
  const { history = [], ...snapshot } = b;
  const nextHistory = [...history, snapshot].slice(-MAX_BRACKET);
  const through = [...b.through, key];
  if (through.length < Math.ceil(b.round.length / 2)) return { ...b, through, history: nextHistory };
  const rank = (k: string) => b.seeds.indexOf(k);
  const next = through.sort((x, y) => rank(x) - rank(y));
  return startRound(next, b.seeds, nextHistory);
}

export function undo(b: Bracket): Bracket {
  const history = b.history ?? [];
  const last = history[history.length - 1];
  return last ? { ...last, history: history.slice(0, -1) } : b;
}

export const canUndo = (b: Bracket) => !!b.history?.length;

/** "Quarter-finals", from how many films are in the round. */
export function roundName(n: number): string {
  if (n <= 2) return 'The Final';
  if (n <= 4) return 'Semi-finals';
  if (n <= 8) return 'Quarter-finals';
  return 'Round of 16';
}
