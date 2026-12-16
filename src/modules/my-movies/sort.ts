import type { LogEntry } from '@/lib/types';

export type SortKey = 'recent' | 'title' | 'yourRating' | 'imdbRating' | 'year';
export type SortDir = 'asc' | 'desc';

export const SORT_OPTIONS: { key: SortKey; label: string; defaultDir: SortDir }[] = [
  { key: 'recent', label: 'Recently Logged', defaultDir: 'desc' },
  { key: 'title', label: 'Title', defaultDir: 'asc' },
  { key: 'yourRating', label: 'Your Rating', defaultDir: 'desc' },
  { key: 'imdbRating', label: 'IMDb Rating', defaultDir: 'desc' },
  { key: 'year', label: 'Release Year', defaultDir: 'desc' },
];

/** Words for each direction, the way Apple's own apps phrase them. */
export function dirLabels(key: SortKey): Record<SortDir, string> {
  if (key === 'title') return { asc: 'A to Z', desc: 'Z to A' };
  if (key === 'year' || key === 'recent') return { desc: 'Newest First', asc: 'Oldest First' };
  return { desc: 'Highest First', asc: 'Lowest First' };
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
/** "The Batman" files under B, as in Apple TV. */
const titleKey = (t: string) => t.replace(/^(the|a|an)\s+/i, '');

/**
 * Sorts a copy of `films`. Films with no value for the key (unrated, no IMDb score yet) always
 * go last, whichever direction is chosen. Ties fall back to title A to Z.
 */
export function sortFilms(
  films: LogEntry[],
  key: SortKey,
  dir: SortDir,
  imdb: (id: string) => string | null | undefined,
): LogEntry[] {
  const sign = dir === 'asc' ? 1 : -1;
  const value = (e: LogEntry): number | string | null => {
    switch (key) {
      case 'recent': return e.updatedAt;
      case 'title': return titleKey(e.title);
      case 'yourRating': return e.rating;
      case 'imdbRating': {
        const n = parseFloat(imdb(e.imdbID) ?? '');
        return Number.isFinite(n) ? n : null;
      }
      case 'year': {
        const n = parseInt(e.year, 10);
        return Number.isFinite(n) ? n : null;
      }
    }
  };
  return films
    .map((e) => ({ e, v: value(e) }))
    .sort((a, b) => {
      if (a.v == null || b.v == null) {
        if (a.v == null && b.v == null) return collator.compare(titleKey(a.e.title), titleKey(b.e.title));
        return a.v == null ? 1 : -1;
      }
      const c = typeof a.v === 'string' && typeof b.v === 'string'
        ? (key === 'title' ? collator.compare(a.v, b.v) : a.v.localeCompare(b.v))
        : (a.v as number) - (b.v as number);
      return c !== 0 ? c * sign : collator.compare(titleKey(a.e.title), titleKey(b.e.title));
    })
    .map((x) => x.e);
}
