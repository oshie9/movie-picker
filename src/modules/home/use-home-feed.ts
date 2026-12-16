import { useEffect, useMemo, useState } from 'react';

import { useLog } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { becauseRowSeeds, filmKey, pickSeeds, rankRecommendations, type Recommendation } from './recommend';
import { hasTmdbKey, relatedTo, tmdbIdFor, trendingFilms, type TmdbFilm } from './tmdb';

export type FeedFilm = TmdbFilm & { because?: LogEntry };

export type FeedRow = {
  id: string;
  title: string;
  /** Small line above the title, e.g. "BECAUSE YOU WATCHED". */
  eyebrow?: string;
  films: FeedFilm[];
  /** How to caption each poster. */
  caption: 'because' | 'year';
};

export type HomeFeed = {
  loading: boolean;
  hero: FeedFilm | null;
  /** Recommendation rows in display order. */
  rows: FeedRow[];
  trending: FeedRow | null;
};

/** Rows shown on Home, kept so the See All page can show the full list without refetching. */
const rowsById = new Map<string, FeedRow>();
export const getFeedRow = (id: string) => rowsById.get(id);

const ROW_LENGTH = 20;

/** Picks one of the top 3 recommendations, changing once a day, so the banner stays fresh. */
function dailyPick<T>(list: T[]): T | null {
  if (!list.length) return null;
  const day = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  return list[day % Math.min(3, list.length)];
}

export function useHomeFeed(): HomeFeed {
  const { entries } = useLog();
  const seeds = useMemo(() => pickSeeds(entries), [entries]);
  const seedKey = seeds.map((s) => s.entry.imdbID).join(',');

  const [related, setRelated] = useState<{ key: string; map: Map<string, TmdbFilm[]>; tmdbIds: Set<number> } | null>(null);
  const [trending, setTrending] = useState<TmdbFilm[] | null>(null);

  useEffect(() => {
    if (!hasTmdbKey()) return;
    let cancelled = false;
    trendingFilms().then((films) => !cancelled && setTrending(films));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!hasTmdbKey()) return;
    let cancelled = false;
    const ids = seedKey ? seedKey.split(',') : [];
    Promise.all(
      ids.map(async (imdbID) => {
        const tmdbId = await tmdbIdFor(imdbID);
        return { imdbID, tmdbId, films: tmdbId ? await relatedTo(tmdbId) : [] };
      }),
    ).then((results) => {
      if (cancelled) return;
      setRelated({
        key: seedKey,
        map: new Map(results.map((r) => [r.imdbID, r.films])),
        tmdbIds: new Set(results.map((r) => r.tmdbId).filter((id): id is number => id != null)),
      });
    });
    return () => { cancelled = true; };
  }, [seedKey]);

  return useMemo<HomeFeed>(() => {
    const ready = related?.key === seedKey;
    const watched = entries.filter((e) => e.status === 'watched');
    const watchedKeys = new Set(watched.map((e) => filmKey(e.title, e.year)));
    const allKeys = new Set(entries.map((e) => filmKey(e.title, e.year)));
    const seedTmdbIds = related?.tmdbIds ?? new Set<number>();

    // Watchlist films may still headline the banner; the rows below only show films you have not logged.
    const ranked: Recommendation[] = ready
      ? rankRecommendations(seeds, related.map, { tmdbIds: seedTmdbIds, keys: watchedKeys })
      : [];
    const fresh = <F extends TmdbFilm>(f: F) => !allKeys.has(filmKey(f.title, f.year)) && !seedTmdbIds.has(f.tmdbId);

    const rows: FeedRow[] = [];
    const topPicks = ranked.filter(fresh).slice(0, ROW_LENGTH);
    if (topPicks.length) rows.push({ id: 'top-picks', title: 'Top Picks for You', films: topPicks, caption: 'because' });
    if (ready) {
      for (const entry of becauseRowSeeds(seeds)) {
        const films = (related.map.get(entry.imdbID) ?? []).filter(fresh).slice(0, ROW_LENGTH);
        if (films.length >= 4) {
          rows.push({ id: `because-${entry.imdbID}`, eyebrow: 'BECAUSE YOU WATCHED', title: entry.title, films, caption: 'year' });
        }
      }
    }

    const trendingRow: FeedRow | null = trending?.length
      ? { id: 'trending', title: 'Popular This Week', films: trending.filter(fresh).slice(0, ROW_LENGTH), caption: 'year' }
      : null;

    for (const row of trendingRow ? [...rows, trendingRow] : rows) rowsById.set(row.id, row);

    const unwatchedTrending = (trending ?? []).filter((f) => !watchedKeys.has(filmKey(f.title, f.year)));
    return {
      loading: hasTmdbKey() && (!!seedKey ? !ready : trending === null),
      hero: dailyPick<FeedFilm>(ranked.length ? ranked : unwatchedTrending),
      rows,
      trending: trendingRow,
    };
  }, [entries, seeds, seedKey, related, trending]);
}
