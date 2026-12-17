import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/** Settings > Movies > Show Watched Badges. One switch for every poster badge in the app. Default on. */
export const BADGES_KEY = 'design:badges:v1';

let enabled = true;
try {
  const raw = Storage.getItemSync(BADGES_KEY);
  if (raw) enabled = JSON.parse(raw)?.enabled !== false;
} catch { /* default on */ }

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export const useBadgesEnabled = () => useSyncExternalStore(subscribe, () => enabled, () => enabled);

export function setBadgesEnabled(next: boolean) {
  enabled = next;
  try { Storage.setItemSync(BADGES_KEY, JSON.stringify({ enabled })); } catch { /* keep in memory */ }
  listeners.forEach((fn) => fn());
}
