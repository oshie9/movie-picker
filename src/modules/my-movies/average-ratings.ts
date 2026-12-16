import Storage from 'expo-sqlite/kv-store';
import { useEffect, useSyncExternalStore } from 'react';

import { getFilm } from '@/lib/api';

/**
 * IMDb average ratings for logged films. The log doesn't store them, so this module
 * fetches them once and caches them on the device, refreshing after a month.
 */
const KEY = 'my-movies:imdb-ratings:v1';
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const CONCURRENCY = 3;

type Cache = Record<string, { r: string | null; t: number }>;

function load(): Cache {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? (JSON.parse(raw) as Cache) : {};
  } catch {
    return {};
  }
}

let cache: Cache = load();
const inFlight = new Set<string>();

function save() {
  try {
    Storage.setItemSync(KEY, JSON.stringify(cache));
  } catch {
    // Not fatal: ratings are fetched again next time.
  }
}

const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Returns IMDb ratings by IMDb id. Fetches the missing ones while `enabled` is true. */
export function useAverageRatings(ids: string[], enabled: boolean): Record<string, { r: string | null } | undefined> {
  const key = ids.join(',');
  const all = useSyncExternalStore(subscribe, () => cache, () => cache);

  useEffect(() => {
    if (!enabled || !key) return;
    let cancelled = false;
    const now = Date.now();
    const queue = key.split(',').filter((id) => (!cache[id] || now - cache[id].t > MAX_AGE) && !inFlight.has(id));

    async function worker() {
      while (queue.length && !cancelled) {
        const id = queue.shift()!;
        inFlight.add(id);
        try {
          const film = await getFilm(id);
          cache = { ...cache, [id]: { r: film.imdbRating, t: Date.now() } };
          save();
          listeners.forEach((fn) => fn());
        } catch {
          // Offline or missing key: leave it out and try again on the next visit.
        } finally {
          inFlight.delete(id);
        }
      }
    }
    for (let i = 0; i < CONCURRENCY; i++) void worker();
    return () => {
      cancelled = true;
    };
  }, [key, enabled]);

  return all;
}
