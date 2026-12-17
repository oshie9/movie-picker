import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/** Backed up to the cloud by the Sync module (key listed in its BACKED_UP_KEYS). */
const KEY = 'achievements:v1';

type State = {
  /** Tier ids whose unlock you've already seen celebrated. Null until the first silent backfill. */
  seen: string[] | null;
  /** Settings switch: play rotation, light sweep and spring on trophies. */
  animate: boolean;
};

function load(): State {
  try {
    const raw = Storage.getItemSync(KEY);
    return { seen: null, animate: true, ...(raw ? (JSON.parse(raw) as Partial<State>) : {}) };
  } catch {
    return { seen: null, animate: true };
  }
}

let state = load();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function setAchievements(patch: Partial<State>) {
  state = { ...state, ...patch };
  Storage.setItemSync(KEY, JSON.stringify(state));
  listeners.forEach((fn) => fn());
}

export function useAchievements() {
  return useSyncExternalStore(subscribe, () => state);
}
