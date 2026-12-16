import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/** A film pinned to the Top 5. Kept self-contained so it shows even if it leaves the log. */
export type PinnedFilm = { imdbID: string; title: string; poster: string | null };

export type Banner = { imdbID: string; title: string; backdrop: string };

export type ProfileData = {
  /** Used when there is no online account yet; the account name wins when there is one. */
  name: string | null;
  bio: string | null;
  /** File in the app's documents folder. */
  photo: string | null;
  /** Chosen backdrop. Null = your highest-rated film's. */
  banner: Banner | null;
  /** Always 5 slots, #1 first. */
  top5: (PinnedFilm | null)[];
};

const KEY = 'profile:v1';
const EMPTY: ProfileData = { name: null, bio: null, photo: null, banner: null, top5: [null, null, null, null, null] };

function load(): ProfileData {
  try {
    const raw = Storage.getItemSync(KEY);
    if (!raw) return EMPTY;
    const data = { ...EMPTY, ...(JSON.parse(raw) as Partial<ProfileData>) };
    data.top5 = Array.from({ length: 5 }, (_, i) => data.top5?.[i] ?? null);
    return data;
  } catch {
    return EMPTY;
  }
}

let state = load();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function setProfile(patch: Partial<ProfileData>) {
  state = { ...state, ...patch };
  Storage.setItemSync(KEY, JSON.stringify(state));
  listeners.forEach((fn) => fn());
}

/** Puts a film in a Top 5 slot (0 = #1), or clears it. A film already pinned elsewhere moves. */
export function pinFilm(slot: number, film: PinnedFilm | null) {
  const top5 = state.top5.map((f) => (film && f?.imdbID === film.imdbID ? null : f));
  top5[slot] = film;
  setProfile({ top5 });
}

export function useProfile() {
  return useSyncExternalStore(subscribe, () => state);
}
