import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/**
 * One switch per place the engine is used. Off: that place goes back to its older weighting
 * (TMDB's related lists weighted by your ratings). Backed up by Sync (BACKED_UP_KEYS).
 */
export type RecsSettings = { pickOfTheDay: boolean; madeForYou: boolean; moreLikeThis: boolean; party: boolean };

export const DEFAULT_RECS_SETTINGS: RecsSettings = { pickOfTheDay: true, madeForYou: true, moreLikeThis: true, party: true };
export const RECS_SETTINGS_KEY = 'recs:settings:v1';

function load(): RecsSettings {
  try {
    const raw = Storage.getItemSync(RECS_SETTINGS_KEY);
    return raw ? { ...DEFAULT_RECS_SETTINGS, ...(JSON.parse(raw) as Partial<RecsSettings>) } : DEFAULT_RECS_SETTINGS;
  } catch {
    return DEFAULT_RECS_SETTINGS;
  }
}

let current = load();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export const useRecsSettings = () => useSyncExternalStore(subscribe, () => current, () => current);
/** For code outside React (Party's deck builder). */
export const getRecsSettings = () => current;

export function setRecsSetting(key: keyof RecsSettings, on: boolean) {
  current = { ...current, [key]: on };
  try { Storage.setItemSync(RECS_SETTINGS_KEY, JSON.stringify(current)); } catch { /* keep in memory */ }
  listeners.forEach((fn) => fn());
}
