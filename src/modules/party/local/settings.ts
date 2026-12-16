import Storage from 'expo-sqlite/kv-store';

/** Pass-the-phone setup, remembered on this phone between parties (key `party:local-settings`). */
export type LocalSettings = {
  players: string[];
  size: number;
  /** TMDB genre names; empty = any. */
  genres: string[];
  includeRewatches: boolean;
  /** Double-tap a poster for "love it". */
  loveSwipe: boolean;
  /** Short plot on each card. No longer offered in setup (the plot is behind ⓘ); kept so old saves load. */
  showPlot: boolean;
  /** Each person sees the films in their own order. */
  shuffleEach: boolean;
  /** Longest film allowed, in minutes. Null = no limit. */
  maxMinutes: number | null;
  /** Slip one surprise film into the deck. */
  wildcard: boolean;
};

const KEY = 'party:local-settings';
export const DEFAULT_SETTINGS: LocalSettings = {
  players: ['', ''],
  size: 30,
  genres: [],
  includeRewatches: false,
  loveSwipe: true,
  showPlot: false,
  shuffleEach: true,
  maxMinutes: null,
  wildcard: true,
};

export function loadSettings(): LocalSettings {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<LocalSettings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: LocalSettings) {
  try {
    Storage.setItemSync(KEY, JSON.stringify(settings));
  } catch {
    // Not worth bothering anyone about: the defaults come back next time.
  }
}

export const playerName = (players: string[], i: number) => players[i]?.trim() || `Player ${i + 1}`;
