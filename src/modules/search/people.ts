import { cachedJson, DAY, HOUR } from '@/design';

import { matchScore, normalize } from './match';
import { OfflineError } from './search';

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_KEY;
const TMDB_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';
const MAX_PEOPLE = 8;

export type PersonResult = {
  id: number;
  name: string;
  /** "Acting", "Directing", ... straight from TMDB, or '' when unknown. */
  department: string;
  photo: string | null;
  /** Up to two of their best known films, for the quiet line under the name. */
  knownFor: string[];
  /** 0 to 1 typo-tolerant match, used to blend people with films under Top Results. */
  score: number;
};

type RawPerson = {
  id: number;
  name: string;
  known_for_department?: string;
  profile_path?: string | null;
  popularity?: number;
  adult?: boolean;
  known_for?: { title?: string; name?: string; media_type?: string }[];
};

/**
 * Actors, directors and other film people matching a name. TMDB search/person, cached on the phone
 * by the shared design-kit cache (failures are never cached). Throws OfflineError when the network
 * fails and nothing is cached.
 */
export async function searchPeople(query: string): Promise<PersonResult[]> {
  const q = normalize(query);
  if (q.length < 2 || !TMDB_KEY) return [];
  const qs = new URLSearchParams({ api_key: TMDB_KEY, query: query.trim(), include_adult: 'false', page: '1' });
  const data = await cachedJson<{ results?: RawPerson[] }>(`${TMDB_URL}/search/person?${qs}`, {
    fresh: HOUR,
    maxStale: DAY * 7,
    valid: (j) => Array.isArray(j?.results),
  });
  if (!data) throw new OfflineError();
  return (data.results ?? [])
    .filter((p) => !p.adult && p.name)
    .map((p) => ({
      id: p.id,
      name: p.name,
      department: p.known_for_department ?? '',
      photo: p.profile_path ? `${TMDB_IMG}/w185${p.profile_path}` : null,
      knownFor: (p.known_for ?? [])
        .filter((k) => k.media_type !== 'tv')
        .map((k) => k.title ?? k.name ?? '')
        .filter(Boolean)
        .slice(0, 2),
      score: matchScore(q, p.name) + 0.12 * Math.min(1, Math.log10(1 + (p.popularity ?? 0)) / 2),
    }))
    .filter((p) => p.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_PEOPLE);
}
