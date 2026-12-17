import { Image } from 'expo-image';
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';

/**
 * On-device cache for TMDB / OMDb (or any JSON GET), the way IMDb and Letterboxd keep things snappy:
 * stale-while-revalidate. A fresh copy is returned at once; a stale copy is also returned at once and
 * quietly refreshed in the background; only a miss waits for the network.
 *
 * - Memory first (instant), then the phone's SQLite store (survives restarts), then the network.
 * - Identical requests in flight share one fetch.
 * - Keys drop the `api_key` / `apikey` query value, so secrets never land in storage keys.
 * - Stored under keys starting `cache:` (separate from each module's own keys).
 */
export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

type Entry = { at: number; value: unknown };

const memory = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_MEMORY = 600;

const keyFor = (url: string) => `cache:${url.replace(/([?&])(api_key|apikey)=[^&]*&?/gi, '$1').replace(/[?&]$/, '')}`;

function remember(key: string, entry: Entry) {
  if (memory.size >= MAX_MEMORY) memory.delete(memory.keys().next().value as string);
  memory.set(key, entry);
}

async function load(key: string): Promise<Entry | undefined> {
  const hit = memory.get(key);
  if (hit) return hit;
  try {
    const raw = await Storage.getItem(key);
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as Entry;
    remember(key, entry);
    return entry;
  } catch {
    return undefined;
  }
}

function save(key: string, value: unknown) {
  const entry = { at: Date.now(), value };
  remember(key, entry);
  Storage.setItem(key, JSON.stringify(entry)).catch(() => {});
}

async function fetchJson<T>(url: string, key: string, valid?: (json: T) => boolean, shape?: (raw: unknown) => T): Promise<T | null> {
  const running = inflight.get(key);
  if (running) return running as Promise<T | null>;
  const p = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const raw = await res.json();
      const json = shape ? shape(raw) : (raw as T); // keep only what the caller needs, so big responses stay small on disk
      if (valid && !valid(json)) return null; // e.g. OMDb's HTTP 200 "Request limit reached!" body: never cache it
      save(key, json);
      return json;
    } catch {
      return null;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

/**
 * GET a JSON URL through the cache. `fresh` is how long a copy counts as fresh (default 1 day);
 * after that it is still served (up to `maxStale`, default 30 days) while a new copy loads.
 * Returns null when there is no copy and the network fails.
 */
export async function cachedJson<T>(url: string, opts: {
  fresh?: number; maxStale?: number; valid?: (json: T) => boolean;
  /** Trims the raw response before it is stored (only what is stored is returned). */
  shape?: (raw: unknown) => T;
} = {}): Promise<T | null> {
  const { fresh = DAY, maxStale = 30 * DAY, valid, shape } = opts;
  const key = keyFor(url);
  const hit = await load(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < fresh) return hit.value as T;
  if (hit && age < maxStale) {
    void fetchJson<T>(url, key, valid, shape); // refresh quietly for next time
    return hit.value as T;
  }
  return (await fetchJson<T>(url, key, valid, shape)) ?? ((hit?.value as T | undefined) ?? null);
}

/** The same, as a hook: `{ data, loading }`. Pass null to skip. */
export function useCachedJson<T>(url: string | null, opts?: { fresh?: number; maxStale?: number }) {
  const [state, setState] = useState<{ url: string | null; data: T | null }>({ url: null, data: null });
  const fresh = opts?.fresh;
  const maxStale = opts?.maxStale;
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    cachedJson<T>(url, { fresh, maxStale }).then((data) => !cancelled && setState({ url, data }));
    return () => { cancelled = true; };
  }, [url, fresh, maxStale]);
  return { data: state.url === url ? state.data : null, loading: !!url && state.url !== url };
}

/**
 * Posters and backdrops: expo-image already keeps them on disk. Use `imageCache` on every <Image>
 * (memory + disk, so a poster seen once shows instantly when scrolling back), and `prefetchImages`
 * for what is about to appear (the next rows, the next swipe cards).
 */
export const imageCache = 'memory-disk' as const;
export function prefetchImages(urls: (string | null | undefined)[]) {
  const list = urls.filter((u): u is string => !!u);
  if (list.length) Image.prefetch(list, 'memory-disk').catch(() => {});
}
