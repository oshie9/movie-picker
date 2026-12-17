import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { SortDir, SortKey } from './sort';

/** Display preferences for the My Movies grid. Owned by the My Movies module. */
export type MyMoviesSettings = {
  /** Master switch. Off gives a clean, poster-only feed. */
  showInfo: boolean;
  showTitle: boolean;
  showYear: boolean;
  /** IMDb average, out of 10. */
  showAverageRating: boolean;
  /** Your own half-star rating. */
  showYourRating: boolean;
  /** Soft dark fade at the bottom of the poster, behind the text. */
  showFade: boolean;
  /** Grid order, picked from the sort button. */
  sortKey: SortKey;
  sortDir: SortDir;
  /** Grid size, changed by pinching the grid. */
  gridSize: GridSize;
  /** Narrow the list from the filter menu. null = any. */
  filterGenre: string | null;
  filterDecade: number | null;
};

/** Pinch out to go up this list (bigger), pinch in to go down. */
export const GRID_SIZES = ['list', 'large', 'regular', 'compact'] as const;
export type GridSize = (typeof GRID_SIZES)[number];
export const GRID_COLUMNS: Record<GridSize, number> = { list: 1, large: 2, regular: 3, compact: 4 };

export const DEFAULT_SETTINGS: MyMoviesSettings = {
  showInfo: true,
  showTitle: true,
  showYear: true,
  showAverageRating: true,
  showYourRating: true,
  showFade: true,
  sortKey: 'recent',
  sortDir: 'desc',
  gridSize: 'regular',
  filterGenre: null,
  filterDecade: null,
};

const KEY = 'my-movies:settings:v1';

function load(): MyMoviesSettings {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<MyMoviesSettings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

let current: MyMoviesSettings = load();
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function setMyMoviesSetting<K extends keyof MyMoviesSettings>(key: K, value: MyMoviesSettings[K]) {
  current = { ...current, [key]: value };
  try {
    Storage.setItemSync(KEY, JSON.stringify(current));
  } catch {
    // Keep the in-memory value even if saving fails.
  }
  listeners.forEach((fn) => fn());
}

export function useMyMoviesSettings() {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** True when at least one line of text would show on a poster. */
export function hasVisibleInfo(s: MyMoviesSettings) {
  return s.showInfo && (s.showTitle || s.showYear || s.showAverageRating || s.showYourRating);
}
