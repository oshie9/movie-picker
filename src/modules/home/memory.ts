import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { FeedFilm } from './use-home-feed';

/**
 * What Discover remembers on this phone (keys start `home:`):
 * - seen: when each recommended film was last shown, so recent ones get pushed down.
 * - hidden: films you said "Not for Me" to. Never shown again.
 * - deck: films you added to your Party Deck from a poster's menu.
 * - tonight: the For You Tonight pick, fixed for the evening.
 */
const DAY = 24 * 60 * 60 * 1000;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    Storage.setItemSync(key, JSON.stringify(value));
  } catch {
    // Losing this memory only makes picks a little less fresh.
  }
}

/* ---------- seen ---------- */
const SEEN = 'home:seen:v1';
/** tmdbId -> last time it was shown on Discover (ms). */
export const readSeen = () => read<Record<string, number>>(SEEN, {});
export function markSeen(ids: number[]) {
  const now = Date.now();
  const seen = readSeen();
  for (const [id, at] of Object.entries(seen)) if (now - at > 7 * DAY) delete seen[id];
  for (const id of ids) seen[id] = now;
  write(SEEN, seen);
}
/** How much to hold back a film shown recently: shown in the last 3 days counts a quarter. */
export const seenPenalty = (seen: Record<string, number>, id: number, now = Date.now()) =>
  seen[id] && now - seen[id] < 3 * DAY ? 0.25 : 1;

/* ---------- small observable stores ---------- */
function store<T>(key: string, fallback: T) {
  let value = read<T>(key, fallback);
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => {
      value = next;
      write(key, next);
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

const hidden = store<number[]>('home:hidden:v1', []);
export const hideFilm = (id: number) => { if (!hidden.get().includes(id)) hidden.set([...hidden.get(), id]); };
/** Films you hid, as a stable list (changes only when you hide one). */
export const useHidden = () => useSyncExternalStore(hidden.subscribe, hidden.get);

const deck = store<FeedFilm[]>('home:party-deck:v1', []);
export const addToDeck = (f: FeedFilm) => { if (!deck.get().some((x) => x.tmdbId === f.tmdbId)) deck.set([f, ...deck.get()].slice(0, 50)); };
export const removeFromDeck = (id: number) => deck.set(deck.get().filter((x) => x.tmdbId !== id));
export const clearDeck = () => deck.set([]);
export const useDeck = () => useSyncExternalStore(deck.subscribe, deck.get);

/* ---------- tonight ---------- */
/** An "evening" runs 5 am to 5 am, so a late film night keeps the same pick past midnight. */
export const eveningKey = (now = new Date()) => {
  const d = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const TONIGHT = 'home:tonight:v1';
export const readTonight = () => read<{ evening: string; film: FeedFilm; reason: string } | null>(TONIGHT, null);
export const saveTonight = (film: FeedFilm, reason: string) => write(TONIGHT, { evening: eveningKey(), film, reason });
