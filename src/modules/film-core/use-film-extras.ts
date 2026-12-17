import { useEffect, useState } from 'react';

import { filmExtras, type FilmExtras } from './tmdb';

/** The film page's TMDB extras. Every module calls this; the request runs once per film. */
export function useFilmExtras(imdbID: string): FilmExtras | null {
  const [state, setState] = useState<{ id: string; data: FilmExtras | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    filmExtras(imdbID).then((data) => { if (!cancelled) setState({ id: imdbID, data }); });
    return () => { cancelled = true; };
  }, [imdbID]);
  return state?.id === imdbID ? state.data : null;
}
