import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { isMoodId, MAX_MOODS, type MoodId, type SourceId, type TimeId } from './moods';

/**
 * Settings > Discovery Queue, plus the last mood(s) / time / source you chose (so the next open starts there).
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

export type LastChoice = { moods: MoodId[]; time: TimeId; source: SourceId };
const LAST_DEFAULT: LastChoice = { moods: [], time: 'any', source: 'anything' };

/**
 * The last choice. Older saves (Find Tonight's first version) kept one `mood`, and some of its ids
 * ('laugh', 'cry') are gone: those are mapped or dropped, never trusted.
 */
export function lastChoice(): LastChoice {
  const raw = read<Partial<LastChoice> & { mood?: string | null }>(FIND_TONIGHT_LAST_KEY, {});
  const legacy: Record<string, MoodId> = { laugh: 'funny', cry: 'romantic' };
  const list: unknown[] = Array.isArray(raw.moods) ? raw.moods : raw.mood ? [legacy[raw.mood] ?? raw.mood] : [];
  const moods = [...new Set(list.filter(isMoodId))].slice(0, MAX_MOODS);
  const time = raw.time === 'short' || raw.time === 'two' || raw.time === 'any' ? raw.time : LAST_DEFAULT.time;
  const source = raw.source === 'watchlist' || raw.source === 'rewatch' || raw.source === 'anything' ? raw.source : LAST_DEFAULT.source;
  return { moods, time, source };
}

export function saveLastChoice(c: LastChoice) {
  try { Storage.setItemSync(FIND_TONIGHT_LAST_KEY, JSON.stringify(c)); } catch { /* not important */ }
}
