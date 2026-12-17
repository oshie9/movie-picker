import { useEffect, useState } from 'react';

import { filmExtras, savedExtras, type FilmExtras } from './tmdb';

/**
 * The film page's TMDB extras. Every module calls this; the request runs once per film, and a copy
 * saved on the phone is shown on the first frame so rows don't pop in late.
 */
/** `undefined` while the first lookup is running (show a skeleton), `null` when TMDB has nothing. */
export function useFilmExtras(imdbID: string): FilmExtras | null | undefined {
  const [state, setState] = useState<{ id: string; data: FilmExtras | null | undefined }>(() => ({ id: imdbID, data: savedExtras(imdbID)?.value }));
  useEffect(() => {
    let cancelled = false;
    filmExtras(imdbID).then((data) => {
      if (!cancelled) setState((s) => (s.id === imdbID && s.data === data ? s : { id: imdbID, data: data ?? s.data ?? null }));
    });
    return () => { cancelled = true; };
  }, [imdbID]);
  return state.id === imdbID ? state.data : savedExtras(imdbID)?.value;
}
