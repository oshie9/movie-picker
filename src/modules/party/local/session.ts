import Storage from 'expo-sqlite/kv-store';

import type { Choice, DeckFilm } from '../swipe-deck';
import type { Bracket } from './solo/bracket';

/**
 * The party in progress, saved on every swipe (key `party:local-session`), so leaving the screen
 * or closing the app never loses anyone's choices. Remove this file and its three calls in
 * local-party-screen.tsx to drop resuming; nothing else depends on it.
 */
export type Game = {
  deck: DeckFilm[];
  players: string[];
  /** Each player's own order of the deck. */
  orders: DeckFilm[][];
  /** choices[player][filmKey] */
  choices: Record<string, Choice>[];
  /** "Just me" games only. */
  solo?: boolean;
  /** Solo head-to-head, once the swipe round is done. */
  bracket?: Bracket;
};

/** Where a saved party picks up again. Setup, loading and the reveal are never saved. */
export type SavedPhase = { kind: 'handoff'; player: number } | { kind: 'swipe'; player: number } | { kind: 'results' } | { kind: 'bracket' };

export type Session = { game: Game; phase: SavedPhase; savedAt: number };

const KEY = 'party:local-session';
/** A party older than this is stale; nobody wants to resume last week's movie night. */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export function loadSession(now: number): Session | null {
  try {
    const raw = Storage.getItemSync(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    if (!s.game?.deck?.length || now - s.savedAt > MAX_AGE_MS) return null;
    return s;
  } catch {
    return null;
  }
}

export function saveSession(game: Game, phase: SavedPhase, now: number) {
  try {
    Storage.setItemSync(KEY, JSON.stringify({ game, phase, savedAt: now } satisfies Session));
  } catch {
    // Resuming is a nicety; the party itself carries on.
  }
}

export function clearSession() {
  try {
    Storage.removeItemSync(KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Swipes made so far, for the resume prompt. */
export const swipesSoFar = (game: Game) => game.choices.reduce((n, c) => n + Object.keys(c).length, 0);
