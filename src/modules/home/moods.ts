/**
 * Mood chips at the top of Home. Each mood is a simple rule on a film's genres (TMDB names), so it
 * can filter every row instantly with no extra network calls.
 */
export type Mood = { id: string; label: string; anyOf: string[]; noneOf?: string[]; allOf?: string[] };

export const MOODS: Mood[] = [
  { id: 'cosy', label: 'Cosy', anyOf: ['Family', 'Animation', 'Comedy', 'Romance', 'Music'], noneOf: ['Horror', 'Thriller', 'War', 'Crime'] },
  { id: 'mind', label: 'Mind-bending', anyOf: ['Science Fiction', 'Mystery', 'Fantasy'], noneOf: ['Family', 'Animation'] },
  { id: 'laugh', label: 'Laugh', anyOf: ['Comedy'], noneOf: ['Horror', 'War'] },
  { id: 'edge', label: 'Edge of Seat', anyOf: ['Thriller', 'Horror', 'Action', 'Crime'], noneOf: ['Family', 'Animation', 'Comedy'] },
  { id: 'tears', label: 'Tearjerker', anyOf: ['Drama'], allOf: [], noneOf: ['Comedy', 'Horror', 'Action', 'Animation'] },
  { id: 'date', label: 'Date Night', anyOf: ['Romance', 'Comedy'], noneOf: ['Horror', 'War', 'Animation', 'Family'] },
];

/** OMDb (IMDb) genre names that differ from TMDB's, so logged films filter the same way. */
const OMDB_TO_TMDB: Record<string, string> = { 'Sci-Fi': 'Science Fiction', Musical: 'Music', Biography: 'History' };

export function matchesMood(genres: string[], mood: Mood | null): boolean {
  if (!mood) return true;
  const g = new Set(genres.map((x) => OMDB_TO_TMDB[x] ?? x));
  if (mood.noneOf?.some((x) => g.has(x))) return false;
  if (mood.allOf?.some((x) => !g.has(x))) return false;
  return mood.anyOf.some((x) => g.has(x));
}
