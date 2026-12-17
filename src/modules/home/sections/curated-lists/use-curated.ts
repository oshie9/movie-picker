import { useEffect, useMemo, useState } from 'react';

import { themeFilms } from '../../catalog';
import { hash, rng, weightedShuffle } from '../../shuffle';
import type { FeedFilm, FeedRow } from '../../use-home-feed';
import { vibeById, VIBES, type Vibe } from './vibes';

/** One curated list on this open. Its id rebuilds the same list anywhere: `curated:<vibe>:<count>:<seed>`. */
export type CuratedPick = { id: string; vibe: Vibe; count: number; seed: number };

/** 10 to 12 vibes for this open, each with its own random length (15 to 40). */
export function drawCurated(seed: number): CuratedPick[] {
  const random = rng(seed ^ 0xc0ffee);
  const n = 10 + Math.floor(random() * 3);
  return weightedShuffle(VIBES, () => 1, random).slice(0, n).map((vibe) => {
    const count = 15 + Math.floor(random() * 26);
    return { id: `curated:${vibe.id}:${count}:${seed}`, vibe, count, seed };
  });
}

export function parseCuratedId(id: string): CuratedPick | null {
  const [tag, vibeId, count, seed] = id.split(':');
  const vibe = tag === 'curated' ? vibeById(vibeId) : undefined;
  return vibe ? { id, vibe, count: Number(count) || 25, seed: Number(seed) || 0 } : null;
}

/** The list's films: a random mix leaning to the best-loved, the same every time for one id. */
export async function curatedFilms(pick: CuratedPick): Promise<FeedFilm[]> {
  const pool = await themeFilms(pick.vibe);
  return weightedShuffle(pool, (_, i) => Math.exp(-i / 25), rng(pick.seed ^ hash(pick.vibe.id))).slice(0, pick.count);
}

/** Loads one curated list as a row (for its card and its page). */
export function useCuratedRow(id: string | undefined): FeedRow | null | undefined {
  const pick = useMemo(() => (id ? parseCuratedId(id) : null), [id]);
  const [row, setRow] = useState<FeedRow | null>();
  useEffect(() => {
    if (!pick) return;
    let live = true;
    curatedFilms(pick)
      .then((films) => { if (live) setRow(films.length ? { id: pick.id, title: pick.vibe.title, films, caption: 'year' } : null); })
      .catch(() => { if (live) setRow(null); });
    return () => { live = false; };
  }, [pick]);
  if (!pick) return null;
  return row === undefined || (row && row.id !== pick.id) ? undefined : row;
}
