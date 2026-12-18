import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/**
 * On/off switches for every film page add-on. Each add-on checks its own switch and renders
 * nothing (or the plain fallback) when off, so any one can be turned off in Settings, or removed
 * from the film page, without touching the others.
 */
export type FilmPageSettings = {
  trailer: boolean;
  castCrew: boolean;
  stills: boolean;
  /** Drag across the stars to rate. Off: tap only. */
  slideToRate: boolean;
  /** A light tick on every half star while sliding. */
  slideHaptics: boolean;
  /** Release pulse, "Logged" check and the 5 star shimmer. */
  ratingEffects: boolean;
  /** "Rate the details" sliders that blend into the stars. */
  ratingDetails: boolean;
  /** "Where to Watch" tile beside Watched and Watchlist, and its sheet. */
  whereToWatch: boolean;
};

export const DEFAULT_FILM_PAGE_SETTINGS: FilmPageSettings = {
  trailer: true, castCrew: true, stills: true, slideToRate: true, slideHaptics: true, ratingEffects: true, ratingDetails: true, whereToWatch: true,
};

const KEY = 'film-page:settings:v1';

function load(): FilmPageSettings {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULT_FILM_PAGE_SETTINGS, ...(JSON.parse(raw) as Partial<FilmPageSettings>) } : DEFAULT_FILM_PAGE_SETTINGS;
  } catch {
    return DEFAULT_FILM_PAGE_SETTINGS;
  }
}

let current = load();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function setFilmPageSetting<K extends keyof FilmPageSettings>(key: K, value: FilmPageSettings[K]) {
  current = { ...current, [key]: value };
  try { Storage.setItemSync(KEY, JSON.stringify(current)); } catch { /* keep in memory */ }
  listeners.forEach((fn) => fn());
}

/** The current switches, outside React (for imperative openers). */
export function getFilmPageSettings() {
  return current;
}

export function useFilmPageSettings() {
  return useSyncExternalStore(subscribe, () => current, () => current);
}
