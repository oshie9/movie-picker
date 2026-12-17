import { router } from 'expo-router';

import type { DeckFilm } from '../swipe-deck';

/** A ready-made deck handed to the pass-the-phone party by another page (e.g. a Home row). */
export type PresetDeck = { films: DeckFilm[]; title: string };

let pending: PresetDeck | null = null;

/**
 * Starts a pass-the-phone party with these films as the deck. Setup only asks who's watching
 * (and the last options), skipping film count, genres and time, and shows `title` on top.
 */
export function startPartyWithFilms(films: DeckFilm[], title: string) {
  pending = { films, title };
  router.push('/pass-the-phone');
}

/** Hands the waiting deck over once, then forgets it. */
export function takePresetDeck(): PresetDeck | null {
  const p = pending;
  pending = null;
  return p;
}
