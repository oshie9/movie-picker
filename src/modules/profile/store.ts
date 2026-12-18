import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/** A film pinned to Favourites. Kept self-contained so it shows even if it leaves the log. */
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
  /** One to five films, in the order you chose them. */
  favourites: PinnedFilm[];
  /** The crowned favourite (long-press on Profile). At most one; null = none. */
  crowned: string | null;
};

export const MAX_FAVOURITES = 5;

const KEY = 'profile:v1';
const EMPTY: ProfileData = { name: null, bio: null, photo: null, banner: null, favourites: [], crowned: null };

function load(): ProfileData {
  try {
    const raw = Storage.getItemSync(KEY);
    if (!raw) return EMPTY;
    const { top5, ...rest } = JSON.parse(raw) as Partial<ProfileData> & { top5?: (PinnedFilm | null)[] };
    const data: ProfileData = { ...EMPTY, ...rest };
    // Older builds kept five fixed slots; keep whatever was chosen, in order.
    if (!rest.favourites && Array.isArray(top5)) data.favourites = top5.filter((f): f is PinnedFilm => !!f);
    data.favourites = (Array.isArray(data.favourites) ? data.favourites : []).slice(0, MAX_FAVOURITES);
    if (!data.favourites.some((f) => f.imdbID === data.crowned)) data.crowned = null;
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

/**
 * Puts a film at a place in Favourites (an index past the end adds it), or removes that place
 * (film null). A film already pinned elsewhere moves. Removing the crowned film clears the crown.
 */
export function pinFilm(slot: number, film: PinnedFilm | null) {
  const list = [...state.favourites];
  const old = list[slot];
  if (!film) {
    if (!old) return;
    list.splice(slot, 1);
  } else {
    const at = list.findIndex((f) => f.imdbID === film.imdbID);
    if (at === slot) list[slot] = film;
    else if (at >= 0) {
      list.splice(at, 1);
      list.splice(Math.min(slot, list.length), 0, film);
    } else if (slot < list.length) list[slot] = film;
    else if (list.length < MAX_FAVOURITES) list.push(film);
    else return;
  }
  const crowned = list.some((f) => f.imdbID === state.crowned) ? state.crowned : null;
  setProfile({ favourites: list, crowned });
}

/** Crowns a favourite, moving the crown from any other. Crowning the crowned one clears it. Returns true when crowned. */
export function toggleCrown(imdbID: string): boolean {
  const crowned = state.crowned === imdbID ? null : imdbID;
  setProfile({ crowned });
  return crowned != null;
}

export function useProfile() {
  return useSyncExternalStore(subscribe, () => state);
}
