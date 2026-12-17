import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

import type { FilmDetails, LogEntry, LogStatus, Review } from './types';

const KEY = 'log:v1';

type Log = Record<string, LogEntry>;

function load(): Log {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? (JSON.parse(raw) as Log) : {};
  } catch {
    return {};
  }
}

type Patch = Partial<Pick<LogEntry, 'status' | 'rating' | 'favorite' | 'details'>>;

type Ctx = {
  entries: LogEntry[];
  get: (imdbID: string) => LogEntry | undefined;
  update: (film: FilmDetails, patch: Patch) => void;
  remove: (imdbID: string) => void;
  /** Logs another viewing (a rewatch) on `date` (ISO, default now). Marks the film watched. */
  addViewing: (film: FilmDetails, date?: string) => void;
  /** Fills in saved film facts (director, countries, genres, art) without touching status or rating. */
  enrich: (film: FilmDetails) => void;
  /** Saves (or with null, deletes) the written review on a logged film. */
  setReview: (imdbID: string, review: Review | null) => void;
  /** Swaps in a whole log (cloud restore). */
  replaceAll: (next: Record<string, LogEntry>) => void;
};

const LogContext = createContext<Ctx | null>(null);

export function LogProvider({ children }: { children: ReactNode }) {
  const [log, setLog] = useState<Log>(load);
  // Background work (Profile's backfill) finishes after newer changes; it must read the latest log.
  const latest = useRef(log);

  const commit = useCallback((next: Log) => {
    latest.current = next;
    setLog(next);
    Storage.setItemSync(KEY, JSON.stringify(next));
  }, []);

  const update = useCallback(
    (film: FilmDetails, patch: Patch) => {
      const now = new Date().toISOString();
      const prev = log[film.imdbID];
      const status: LogStatus =
        patch.status ?? (patch.rating != null ? 'watched' : prev?.status ?? 'watchlist');
      const watchedAt = status === 'watched' ? prev?.watchedAt ?? now : null;
      const entry: LogEntry = {
        ...facts(film),
        rating: prev?.rating ?? null,
        favorite: prev?.favorite ?? false,
        review: prev?.review ?? null,
        details: prev?.details ?? null,
        ...patch,
        status,
        updatedAt: now,
        watchedAt,
        viewings: watchedAt ? (prev && viewingsOf(prev).length ? viewingsOf(prev) : [watchedAt]) : [],
      };
      commit({ ...log, [film.imdbID]: entry });
    },
    [log, commit],
  );

  const addViewing = useCallback(
    (film: FilmDetails, date?: string) => {
      const now = new Date().toISOString();
      const prev = log[film.imdbID];
      const when = date ?? now;
      const viewings = [...(prev ? viewingsOf(prev) : []), when].sort();
      const entry: LogEntry = {
        ...facts(film),
        rating: prev?.rating ?? null,
        favorite: prev?.favorite ?? false,
        review: prev?.review ?? null,
        details: prev?.details ?? null,
        status: 'watched',
        updatedAt: now,
        watchedAt: viewings[0],
        viewings,
      };
      commit({ ...log, [film.imdbID]: entry });
    },
    [log, commit],
  );

  const enrich = useCallback(
    (film: FilmDetails) => {
      const current = latest.current;
      const prev = current[film.imdbID];
      if (!prev) return;
      const next = { ...current, [film.imdbID]: { ...prev, ...facts(film), poster: prev.poster ?? film.poster, backdrop: prev.backdrop ?? film.backdrop } };
      commit(next);
    },
    [commit],
  );

  const setReview = useCallback(
    (imdbID: string, review: Review | null) => {
      const current = latest.current;
      const prev = current[imdbID];
      if (!prev) return;
      commit({ ...current, [imdbID]: { ...prev, review, updatedAt: new Date().toISOString() } });
    },
    [commit],
  );

  const remove = useCallback(
    (imdbID: string) => {
      const next = { ...log };
      delete next[imdbID];
      commit(next);
    },
    [log, commit],
  );

  const replaceAll = useCallback((next: Log) => commit(next), [commit]);

  const value = useMemo<Ctx>(
    () => ({
      entries: Object.values(log).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      get: (id) => log[id],
      update,
      remove,
      addViewing,
      enrich,
      setReview,
      replaceAll,
    }),
    [log, update, remove, addViewing, enrich, setReview, replaceAll],
  );

  return <LogContext.Provider value={value}>{children}</LogContext.Provider>;
}

export function useLog() {
  const ctx = useContext(LogContext);
  if (!ctx) throw new Error('useLog must be used inside LogProvider');
  return ctx;
}

/** The film facts every entry keeps, taken from the film page's details. */
function facts(film: FilmDetails) {
  return {
    imdbID: film.imdbID,
    title: film.title,
    year: film.year,
    poster: film.poster,
    backdrop: film.backdrop,
    genres: film.genres,
    runtimeMinutes: film.runtimeMinutes,
    director: film.director,
    countries: film.countries,
  };
}

/** Every viewing of a film, oldest first. Works for entries saved before viewings existed. */
export function viewingsOf(e: LogEntry): string[] {
  if (e.status !== 'watched') return [];
  if (e.viewings?.length) return e.viewings;
  return e.watchedAt ? [e.watchedAt] : [];
}

export function starString(rating: number | null) {
  if (!rating) return '';
  return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
}
