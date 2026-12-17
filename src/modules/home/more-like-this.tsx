import { useEffect, useMemo, useState } from 'react';

import { useLog } from '@/lib/store';
import { moreLikeThis, useRecsSettings } from '@/modules/recs';

import { filmKey } from './recommend';
import { FeedShelf } from './shelf';
import { relatedTo, tmdbIdFor } from './tmdb';
import type { FeedFilm } from './use-home-feed';

/**
 * "More Like This" row for the bottom of a film page, like Apple TV shows under a title.
 * Uses the shared engine (src/modules/recs): same director, themes, cast, era and tone, each poster with a
 * short reason ("Same director"). Falls back to TMDB's related list when the engine is off or fails.
 * Hides films you have already watched.
 */
export function MoreLikeThis({ imdbID }: { imdbID: string }) {
  const { entries } = useLog();
  const smart = useRecsSettings().moreLikeThis;
  const [films, setFilms] = useState<{ id: string; list: FeedFilm[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let list: FeedFilm[] = [];
      if (smart) {
        const recs = await moreLikeThis({ imdbID }, { limit: 24 }).catch(() => []);
        list = recs.map((r) => ({
          tmdbId: r.tmdbId, title: r.title, year: r.year, poster: r.poster, backdrop: r.backdrop, genres: r.genres,
          overview: r.overview, voteAverage: r.voteAverage, voteCount: r.voteCount, reason: r.shortReason,
        }));
      }
      if (list.length < 4) {
        const tmdbId = await tmdbIdFor(imdbID);
        list = tmdbId ? await relatedTo(tmdbId) : [];
      }
      if (!cancelled) setFilms({ id: imdbID, list });
    })();
    return () => { cancelled = true; };
  }, [imdbID, smart]);

  // Filtered once when the list loads, so a film you just marked doesn't vanish from under your finger.
  const list = useMemo(() => {
    if (films?.id !== imdbID) return [];
    const watched = new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year)));
    return films.list.filter((f) => !watched.has(filmKey(f.title, f.year))).slice(0, 20);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [films, imdbID]);
  if (films?.id !== imdbID || !list.length) return null;
  return <FeedShelf row={{ id: `related-${imdbID}`, title: 'More Like This', films: list, caption: 'reason' }} seeAll={false} />;
}
