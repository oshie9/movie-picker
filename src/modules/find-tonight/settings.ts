import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { MoodId, SourceId, TimeId } from './moods';

/**
 * Settings > Find Tonight, plus the last mood / time / source you chose (so the next open starts there).
 * Both keys are backed up by Sync (BACKED_UP_KEYS).
 */
export type FindTonightSettings = {
  /** The whole feature: Discover card, the /find page and the Watchlist button. */
  enabled: boolean;
  /** The Watchlist Roulette button on Movies > Watchlist. */
  rouletteButton: boolean;
};

export const FIND_TONIGHT_SETTINGS_KEY = 'find-tonight:settings:v1';
export const FIND_TONIGHT_LAST_KEY = 'find-tonight:last:v1';
export const FIND_TONIGHT_KV_KEYS = [FIND_TONIGHT_SETTINGS_KEY, FIND_TONIGHT_LAST_KEY] as const;

const DEFAULTS: FindTonightSettings = { enabled: true, rouletteButton: true };

function read<T extends object>(key: string, fallback: T): T {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as Partial<T>) } : fallback;
  } catch {
    return fallback;
  }
}

let current = read(FIND_TONIGHT_SETTINGS_KEY, DEFAULTS);
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export const useFindTonightSettings = () => useSyncExternalStore(subscribe, () => current, () => current);
export const useFindTonightEnabled = () => useFindTonightSettings().enabled;

export function setFindTonightSetting(key: keyof FindTonightSettings, on: boolean) {
  current = { ...current, [key]: on };
  try { Storage.setItemSync(FIND_TONIGHT_SETTINGS_KEY, JSON.stringify(current)); } catch { /* keep in memory */ }
  listeners.forEach((fn) => fn());
}

export type LastChoice = { mood: MoodId | null; time: TimeId; source: SourceId };
const LAST_DEFAULT: LastChoice = { mood: null, time: 'any', source: 'anything' };

export const lastChoice = (): LastChoice => read(FIND_TONIGHT_LAST_KEY, LAST_DEFAULT);

export function saveLastChoice(c: LastChoice) {
  try { Storage.setItemSync(FIND_TONIGHT_LAST_KEY, JSON.stringify(c)); } catch { /* not important */ }
}
