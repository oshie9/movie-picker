import { tmdb } from '@/modules/film-core';

/**
 * Runtime, age rating and logline from TMDB alone (no OMDb). The same read as Discover's filmFacts()
 * (Pick of the Day): `/movie/{id}` with release dates, through the shared on-device cache.
 * Find Tonight may import only @/design, recs and film-core, so it keeps its own copy of the call.
 */
export type Facts = { runtime: number | null; certification: string | null; logline: string | null };

const known = new Map<number, Promise<Facts>>();

function firstSentence(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  const m = t.match(/^.{20,}?[.!?](?=\s|$)/);
  const s = (m ? m[0] : t).trim();
  return s.length > 140 ? `${s.slice(0, 137).replace(/\s+\S*$/, '')}…` : s;
}

type Raw = {
  runtime?: number | null; tagline?: string | null; overview?: string | null;
  release_dates?: { results?: { iso_3166_1: string; release_dates: { certification?: string }[] }[] };
};

export function filmFacts(tmdbId: number): Promise<Facts> {
  const hit = known.get(tmdbId);
  if (hit) return hit;
  const run = tmdb<Raw>(`/movie/${tmdbId}`, { append_to_response: 'release_dates' }).then((data) => {
    if (!data) throw new Error('no facts');
    const us = data.release_dates?.results?.find((r) => r.iso_3166_1 === 'US');
    return {
      runtime: data.runtime || null,
      certification: us?.release_dates.map((d) => d.certification?.trim()).find(Boolean) ?? null,
      logline: data.tagline?.trim() || firstSentence(data.overview ?? ''),
    };
  });
  known.set(tmdbId, run);
  run.catch(() => known.delete(tmdbId));
  return run;
}

/** Facts for many films, at most 6 requests at once. Failures come back as null. */
export async function factsFor(ids: number[]): Promise<Map<number, Facts | null>> {
  const out = new Map<number, Facts | null>();
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const id = ids[next++];
      out.set(id, await filmFacts(id).catch(() => null));
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, ids.length) }, worker));
  return out;
}

export function formatRuntime(minutes: number | null) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}
