import { useEffect, useMemo, useState } from 'react';

import { useLog } from '@/lib/store';
import { filmKey, recommendFromSeeds, useRecsSettings, type RecsSettings, type Recommendation } from '@/modules/recs';

import { useHidden } from '../memory';
import { pickSeeds } from '../recommend';
import type { FeedFilm } from '../use-home-feed';

/** If the engine hasn't answered by then (first open on a slow network), the older ranking is used. */
const PATIENCE_MS = 8000;

const toFeed = (r: Recommendation): FeedFilm => ({
  tmdbId: r.tmdbId, title: r.title, year: r.year, poster: r.poster, backdrop: r.backdrop, genres: r.genres,
  overview: r.overview, voteAverage: r.voteAverage, voteCount: r.voteCount, reason: r.tasteReason,
});

/**
 * Your taste through the shared engine (src/modules/recs): best first, nothing you've logged or hidden,
 * each with a "Because you loved X" line. `films` is null when the switch is off, there's no taste yet,
 * or the engine failed or was too slow; callers then use the older ranking.
 */
export function useSmartTaste(which: keyof Pick<RecsSettings, 'pickOfTheDay' | 'madeForYou'>): { films: FeedFilm[] | null; loading: boolean } {
  const on = useRecsSettings()[which];
  const { entries } = useLog();
  const hidden = useHidden();

  const seeds = useMemo(() => pickSeeds(entries, 12, 3).map((s) => ({
    imdbID: s.entry.imdbID, title: s.entry.title, weight: s.weight,
    verb: ((s.entry.rating ?? 0) >= 4.5 || s.entry.favorite ? 'loved' : 'liked') as 'loved' | 'liked',
  })), [entries]);
  const loggedKey = useMemo(() => entries.map((e) => filmKey(e.title, e.year)).sort().join(','), [entries]);
  const runKey = `${seeds.map((s) => `${s.imdbID}:${s.weight.toFixed(2)}`).join('|')}#${loggedKey}#${hidden.join(',')}`;

  const [result, setResult] = useState<{ key: string; films: FeedFilm[] } | null>(null);
  const [gaveUp, setGaveUp] = useState<string | null>(null);

  useEffect(() => {
    if (!on || !seeds.length) return;
    let live = true;
    const timer = setTimeout(() => live && setGaveUp(runKey), PATIENCE_MS);
    const exclude = { tmdbIds: new Set(hidden), keys: new Set(loggedKey ? loggedKey.split(',') : []) };
    recommendFromSeeds(seeds, { limit: 40, depth: 48, exclude })
      .then((list) => { if (live) setResult({ key: runKey, films: list.length >= 3 ? list.map(toFeed) : [] }); })
      .catch(() => { if (live) setResult({ key: runKey, films: [] }); })
      .finally(() => clearTimeout(timer));
    return () => { live = false; clearTimeout(timer); };
    // runKey covers seeds, logged films and hidden films.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, runKey]);

  if (!on || !seeds.length) return { films: null, loading: false };
  // While a new run loads (you just logged a film), keep showing the last list.
  if (result) return { films: result.films.length ? result.films : null, loading: false };
  return { films: null, loading: gaveUp !== runKey };
}
