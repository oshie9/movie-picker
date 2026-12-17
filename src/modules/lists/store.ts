import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { LogEntry } from '@/lib/types';

/**
 * Lists: your own named collections of films (watched or not). Kept on the phone under
 * `lists:v1` and backed up to the cloud by the Sync module.
 */
export type ListFilm = {
  /** imdbID when known (almost always), otherwise `tmdb:<id>`. */
  key: string;
  imdbID: string | null;
  tmdbId?: number | null;
  title: string;
  year: string;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  addedAt: string;
};

/** What the cover shows. `auto` = the first posters as a mosaic. */
export type ListCover = { kind: 'auto' } | { kind: 'poster' | 'backdrop'; key: string };

export type FilmList = {
  id: string;
  name: string;
  emoji: string | null;
  description: string;
  /** Numbers the films 1, 2, 3... in their order. */
  ranked: boolean;
  cover: ListCover;
  films: ListFilm[];
  createdAt: string;
  updatedAt: string;
};

export type FilmInput = Omit<ListFilm, 'addedAt' | 'key'> & { key?: string };

const KEY = 'lists:v1';
const SETTINGS_KEY = 'lists:settings:v1';
export const LISTS_KV_KEYS = [KEY, SETTINGS_KEY];

function read<T>(key: string, fallback: T): T {
  try {
    const raw = Storage.getItemSync(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

let lists: FilmList[] = read<FilmList[]>(KEY, []);
let settings: { enabled: boolean } = { enabled: true, ...read(SETTINGS_KEY, {}) };
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const emit = () => listeners.forEach((fn) => fn());

function save(next: FilmList[]) {
  lists = next;
  try { Storage.setItemSync(KEY, JSON.stringify(next)); } catch { /* keep in memory */ }
  emit();
}

export const useLists = () => useSyncExternalStore(subscribe, () => lists, () => lists);
export const useList = (id: string | undefined) =>
  useSyncExternalStore(subscribe, () => lists.find((l) => l.id === id), () => lists.find((l) => l.id === id));
export const getLists = () => lists;

export const useListsEnabled = () => useSyncExternalStore(subscribe, () => settings.enabled, () => settings.enabled);
export function setListsEnabled(enabled: boolean) {
  settings = { ...settings, enabled };
  try { Storage.setItemSync(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* keep in memory */ }
  emit();
}

const now = () => new Date().toISOString();
const keyOf = (f: FilmInput) => f.key ?? f.imdbID ?? `tmdb:${f.tmdbId}`;

function patch(id: string, fn: (l: FilmList) => FilmList) {
  save(lists.map((l) => (l.id === id ? { ...fn(l), updatedAt: now() } : l)));
}

export function createList(input: Pick<FilmList, 'name' | 'emoji' | 'description' | 'ranked'>, films: FilmInput[] = []): string {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const t = now();
  const list: FilmList = { id, ...input, cover: { kind: 'auto' }, films: [], createdAt: t, updatedAt: t };
  save([list, ...lists]);
  if (films.length) addFilms(id, films);
  return id;
}

export function updateList(id: string, p: Partial<Pick<FilmList, 'name' | 'emoji' | 'description' | 'ranked' | 'cover'>>) {
  patch(id, (l) => ({ ...l, ...p }));
}

export function deleteList(id: string) {
  save(lists.filter((l) => l.id !== id));
}

/** Adds films to the end, skipping ones already there. Returns how many were new. */
export function addFilms(id: string, films: FilmInput[]): number {
  let added = 0;
  patch(id, (l) => {
    const have = new Set(l.films.map((f) => f.key));
    const fresh: ListFilm[] = [];
    for (const f of films) {
      const key = keyOf(f);
      if (have.has(key)) continue;
      have.add(key);
      fresh.push({ ...f, key, addedAt: now() });
    }
    added = fresh.length;
    return { ...l, films: [...l.films, ...fresh] };
  });
  return added;
}

export function removeFilm(id: string, key: string) {
  patch(id, (l) => ({
    ...l,
    films: l.films.filter((f) => f.key !== key),
    cover: l.cover.kind !== 'auto' && l.cover.key === key ? { kind: 'auto' } : l.cover,
  }));
}

export function toggleFilm(id: string, film: FilmInput): boolean {
  const list = lists.find((l) => l.id === id);
  const key = keyOf(film);
  if (list?.films.some((f) => f.key === key)) {
    removeFilm(id, key);
    return false;
  }
  addFilms(id, [film]);
  return true;
}

/** Saves a new order (keys, first to last). Unknown keys are ignored, missing ones kept at the end. */
export function reorderFilms(id: string, keys: string[]) {
  patch(id, (l) => {
    const byKey = new Map(l.films.map((f) => [f.key, f]));
    const ordered = keys.map((k) => byKey.get(k)).filter((f): f is ListFilm => !!f);
    const rest = l.films.filter((f) => !keys.includes(f.key));
    return { ...l, films: [...ordered, ...rest] };
  });
}

export const filmFromLog = (e: LogEntry): FilmInput => ({
  imdbID: e.imdbID, title: e.title, year: e.year, poster: e.poster, backdrop: e.backdrop, genres: e.genres,
});

/** Fills in art and genres for a film added from search (search results carry only a poster). */
export function enrichFilm(id: string, key: string, p: Partial<Pick<ListFilm, 'backdrop' | 'genres' | 'poster' | 'year'>>) {
  const list = lists.find((l) => l.id === id);
  if (!list?.films.some((f) => f.key === key)) return;
  save(lists.map((l) => (l.id === id ? { ...l, films: l.films.map((f) => (f.key === key ? { ...f, ...p, poster: f.poster ?? p.poster ?? null } : f)) } : l)));
}
