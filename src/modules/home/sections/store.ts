import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/**
 * Settings > Discover: one switch per Discover section. Stored as { [sectionId]: boolean }; a section
 * that isn't listed uses its default from the registry. Backed up by Sync (BACKED_UP_KEYS).
 */
export const SECTIONS_KEY = 'home:sections:v1';

let state: Record<string, boolean> = {};
try {
  const raw = Storage.getItemSync(SECTIONS_KEY);
  if (raw) state = JSON.parse(raw) ?? {};
} catch { /* defaults */ }

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export const useSectionSwitches = () => useSyncExternalStore(subscribe, () => state, () => state);

export function setSectionEnabled(id: string, on: boolean) {
  state = { ...state, [id]: on };
  try { Storage.setItemSync(SECTIONS_KEY, JSON.stringify(state)); } catch { /* keep in memory */ }
  listeners.forEach((fn) => fn());
}
