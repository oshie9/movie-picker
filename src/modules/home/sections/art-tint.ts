import { useEffect, useState } from 'react';

import { discoverFilms, type TmdbFilm } from '../tmdb';

/** Mixes a #RRGGBB colour toward black (amount 0..1). */
export function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c * (1 - amount)).toString(16).padStart(2, '0');
  return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

/** The best-known film for some discover params (cached 7 days), for tile artwork. */
export function useCoverFilm(params: Record<string, string>, pick: (f: TmdbFilm) => boolean): TmdbFilm | null {
  const key = JSON.stringify(params);
  const [film, setFilm] = useState<{ key: string; film: TmdbFilm | null } | null>(null);
  useEffect(() => {
    let live = true;
    discoverFilms({ ...JSON.parse(key), sort_by: 'vote_count.desc' }, [1])
      .then((list) => { if (live) setFilm({ key, film: list.find(pick) ?? null }); })
      .catch(() => {});
    return () => { live = false; };
    // `pick` is a stable rule per caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return film?.key === key ? film.film : null;
}
