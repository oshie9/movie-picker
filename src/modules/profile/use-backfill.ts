import { useEffect } from 'react';

import { getFilm } from '@/lib/api';
import { useLog } from '@/lib/store';

const tried = new Set<string>();

/**
 * Films logged before the Profile foundation have no director or countries saved. Quietly fetch
 * them a few at a time while Profile is open, so later Profile features (taste, passport,
 * achievements) have the data. Each film is tried once per app launch.
 */
export function useBackfill() {
  const { entries, enrich } = useLog();
  const next = entries.find((e) => e.status === 'watched' && e.countries === undefined && !tried.has(e.imdbID));
  useEffect(() => {
    if (!next) return;
    tried.add(next.imdbID);
    getFilm(next.imdbID).then(enrich).catch(() => {});
  }, [next, enrich]);
}
