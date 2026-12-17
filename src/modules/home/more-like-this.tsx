import { useEffect, useMemo, useState } from 'react';

import { useLog } from '@/lib/store';

import { filmKey } from './recommend';
import { FeedShelf } from './shelf';
import { relatedTo, tmdbIdFor, type TmdbFilm } from './tmdb';

/**
 * "More Like This" row for the bottom of a film page, like Apple TV shows under a title.
 * Hides films you have already watched.
 */
export function MoreLikeThis({ imdbID }: { imdbID: string }) {
  const { entries } = useLog();
  const [films, setFilms] = useState<{ id: string; list: TmdbFilm[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const tmdbId = await tmdbIdFor(imdbID);
      const list = tmdbId ? await relatedTo(tmdbId) : [];
      if (!cancelled) setFilms({ id: imdbID, list });
    })();
    return () => { cancelled = true; };
  }, [imdbID]);

  // Filtered once when the list loads, so a film you just marked doesn't vanish from under your finger.
  const list = useMemo(() => {
    if (films?.id !== imdbID) return [];
    const watched = new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year)));
    return films.list.filter((f) => !watched.has(filmKey(f.title, f.year))).slice(0, 20);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [films, imdbID]);
  if (films?.id !== imdbID || !list.length) return null;
  return <FeedShelf row={{ id: `related-${imdbID}`, title: 'More Like This', films: list, caption: 'year' }} seeAll={false} />;
}
