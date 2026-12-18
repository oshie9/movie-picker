/**
 * Watch providers from TMDB (/movie/{id}/watch/providers, data by JustWatch). One request per film
 * through film-core's cached `tmdb` (on-device, stale-while-revalidate), holding every region, so
 * switching region never refetches. Region choice is remembered on this phone.
 */
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { filmExtras, tmdb, TMDB_IMG } from '@/modules/film-core';

type RawProvider = { provider_id: number; provider_name: string; logo_path?: string | null; display_priority?: number };
type RawRegion = { link?: string; flatrate?: RawProvider[]; free?: RawProvider[]; ads?: RawProvider[]; rent?: RawProvider[]; buy?: RawProvider[] };
export type ProviderResults = Record<string, RawRegion>;

export type Offer = { id: number; name: string; logo: string | null; note: string | null };
export type Availability = { link: string; stream: Offer[]; rent: Offer[]; buy: Offer[] };

/** Who to look up: a film page passes its IMDb id; Party and Discover may only know the TMDB id. */
export type WatchTarget = { imdbID?: string | null; tmdbId?: number | null; title: string };

export async function resolveTmdbId(t: WatchTarget): Promise<number | null> {
  if (t.tmdbId) return t.tmdbId;
  if (!t.imdbID) return null;
  return (await filmExtras(t.imdbID))?.tmdbId ?? null;
}

export async function providerResults(tmdbId: number): Promise<ProviderResults | null> {
  const r = await tmdb<{ results?: ProviderResults }>(`/movie/${tmdbId}/watch/providers`);
  return r?.results ?? null;
}

const toOffers = (list: RawProvider[] | undefined, note: string | null): (Offer & { p: number })[] =>
  (list ?? []).map((p) => ({
    id: p.provider_id, name: p.provider_name, note,
    logo: p.logo_path ? `${TMDB_IMG}/w154${p.logo_path}` : null, p: p.display_priority ?? 99,
  }));

const tidy = (list: (Offer & { p: number })[]): Offer[] =>
  list.filter((o, i, a) => a.findIndex((q) => q.id === o.id) === i)
    .sort((a, b) => a.p - b.p)
    .map(({ p: _p, ...o }) => o);

/** Stream (subscription, then free, then with ads), Rent, Buy for one region. */
export function availabilityIn(results: ProviderResults | null, region: string, tmdbId: number): Availability {
  const r = results?.[region];
  return {
    link: r?.link ?? `https://www.themoviedb.org/movie/${tmdbId}/watch?locale=${region}`,
    stream: tidy([...toOffers(r?.flatrate, 'Subscription'), ...toOffers(r?.free, 'Free'), ...toOffers(r?.ads, 'Free with ads')]),
    rent: tidy(toOffers(r?.rent, null)),
    buy: tidy(toOffers(r?.buy, null)),
  };
}

/** Results for a film, or `undefined` while loading, `null` on failure. */
export function useProviderResults(tmdbId: number | null | undefined) {
  const [state, setState] = useState<{ id: number; r: ProviderResults | null } | null>(null);
  useEffect(() => {
    if (!tmdbId) return;
    let alive = true;
    providerResults(tmdbId).then((r) => alive && setState({ id: tmdbId, r })).catch(() => alive && setState({ id: tmdbId, r: null }));
    return () => { alive = false; };
  }, [tmdbId]);
  return tmdbId && state?.id === tmdbId ? state.r : undefined;
}

// ---- Region -----------------------------------------------------------------------------------

/** The phone's region ("GB" from "en-GB"). US when unknown. */
export function deviceRegion(): string {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale;
    const r = tag.split(/[-_]/).find((p, i) => i > 0 && /^[A-Za-z]{2}$/.test(p));
    return r ? r.toUpperCase() : 'US';
  } catch {
    return 'US';
  }
}

const REGION_KEY = 'film-where-to-watch:region:v1';
let region = (() => {
  try { return Storage.getItemSync(REGION_KEY) || deviceRegion(); } catch { return deviceRegion(); }
})();
const listeners = new Set<() => void>();

export function setRegion(code: string) {
  region = code;
  try {
    // Back on the phone's own region: forget the override so it follows the phone again.
    if (code === deviceRegion()) Storage.removeItemSync(REGION_KEY);
    else Storage.setItemSync(REGION_KEY, code);
  } catch { /* in memory only */ }
  listeners.forEach((fn) => fn());
}

export function useRegion() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => region, () => region);
}

/** "🇬🇧" from "GB". */
export const flagOf = (code: string) =>
  /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐';

/** English region names from TMDB, cached like everything else. Falls back to the code. */
export function useRegionNames() {
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    tmdb<{ results?: { iso_3166_1: string; english_name: string }[] }>('/watch/providers/regions').then((r) => {
      if (!alive || !r?.results) return;
      setNames(Object.fromEntries(r.results.map((x) => [x.iso_3166_1, x.english_name])));
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return names;
}
