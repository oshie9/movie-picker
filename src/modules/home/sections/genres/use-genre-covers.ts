import { useEffect, useState } from 'react';

import { discoverFilms, type TmdbFilm } from '../../tmdb';

type GenreRef = { id: number; minVotes: number };

/**
 * One poster per genre tile: the most popular well-known film of that genre right now (TMDB discover,
 * popularity order, with a vote-count floor so only proper hits qualify). No film appears on two
 * tiles: tiles are filled in grid order and each takes its most popular film not already used.
 * Animated films only count for Animation, so a family hit can't stand in for Comedy or Drama.
 * Each query goes through the shared cache (fresh 7 days).
 */
export function useGenreCovers(genres: readonly GenreRef[]): Record<number, TmdbFilm> {
  const [covers, setCovers] = useState<Record<number, TmdbFilm>>({});
  const key = genres.map((g) => g.id).join(',');

  useEffect(() => {
    let live = true;
    Promise.all(genres.map((g) =>
      discoverFilms({
        with_genres: String(g.id),
        ...(g.id === 16 ? {} : { without_genres: '16' }),
        sort_by: 'popularity.desc',
        'vote_count.gte': String(g.minVotes),
      }, [1]).catch(() => [] as TmdbFilm[]),
    )).then((lists) => {
      if (!live) return;
      const used = new Set<number>();
      const next: Record<number, TmdbFilm> = {};
      genres.forEach((g, i) => {
        const pick = lists[i].find((f) => f.poster && !used.has(f.tmdbId));
        if (pick) { used.add(pick.tmdbId); next[g.id] = pick; }
      });
      setCovers(next);
    });
    return () => { live = false; };
    // `key` stands for the genre list, which is a constant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return covers;
}
