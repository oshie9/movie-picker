import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { FilmDetails, LogEntry, LogStatus } from './types';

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

type Patch = Partial<Pick<LogEntry, 'status' | 'rating' | 'favorite'>>;

type Ctx = {
  entries: LogEntry[];
  get: (imdbID: string) => LogEntry | undefined;
  update: (film: FilmDetails, patch: Patch) => void;
  remove: (imdbID: string) => void;
};

const LogContext = createContext<Ctx | null>(null);

export function LogProvider({ children }: { children: ReactNode }) {
  const [log, setLog] = useState<Log>(load);

  const commit = useCallback((next: Log) => {
    setLog(next);
    Storage.setItemSync(KEY, JSON.stringify(next));
  }, []);

  const update = useCallback(
    (film: FilmDetails, patch: Patch) => {
      const now = new Date().toISOString();
      const prev = log[film.imdbID];
      const status: LogStatus =
        patch.status ?? (patch.rating != null ? 'watched' : prev?.status ?? 'watchlist');
      const entry: LogEntry = {
        imdbID: film.imdbID,
        title: film.title,
        year: film.year,
        poster: film.poster,
        backdrop: film.backdrop,
        genres: film.genres,
        runtimeMinutes: film.runtimeMinutes,
        rating: prev?.rating ?? null,
        favorite: prev?.favorite ?? false,
        ...patch,
        status,
        updatedAt: now,
        watchedAt: status === 'watched' ? prev?.watchedAt ?? now : null,
      };
      commit({ ...log, [film.imdbID]: entry });
    },
    [log, commit],
  );

  const remove = useCallback(
    (imdbID: string) => {
      const next = { ...log };
      delete next[imdbID];
      commit(next);
    },
    [log, commit],
  );

  const value = useMemo<Ctx>(
    () => ({
      entries: Object.values(log).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      get: (id) => log[id],
      update,
      remove,
    }),
    [log, update, remove],
  );

  return <LogContext.Provider value={value}>{children}</LogContext.Provider>;
}

export function useLog() {
  const ctx = useContext(LogContext);
  if (!ctx) throw new Error('useLog must be used inside LogProvider');
  return ctx;
}

export function starString(rating: number | null) {
  if (!rating) return '';
  return '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '');
}
