import type { LogEntry } from '@/lib/types';

export type TierId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';
export type Tier = { id: TierId; name: string; goal: number; art: number | null; glow: string };

/**
 * One achievement line, the template for the rest: Films Logged. Copy this shape (id, title,
 * count function, tiers) for the next line. Diamond is defined but hidden until it has art.
 */
export const FILMS_LOGGED = {
  id: 'films-logged',
  title: 'Films Logged',
  describe: (goal: number) => `Log ${goal.toLocaleString()} films you've watched. Rewatches don't count.`,
  count: (entries: LogEntry[]) => entries.filter((e) => e.status === 'watched').length,
  tiers: [
    { id: 'bronze', name: 'Bronze', goal: 10, art: require('../../../assets/trophies/bronze.png'), glow: '#D58A5A' },
    { id: 'silver', name: 'Silver', goal: 100, art: require('../../../assets/trophies/silver.png'), glow: '#D9DDE3' },
    { id: 'gold', name: 'Gold', goal: 500, art: require('../../../assets/trophies/gold.png'), glow: '#F5C04A' },
    { id: 'platinum', name: 'Platinum', goal: 1000, art: require('../../../assets/trophies/platinum.png'), glow: '#9CC8FF' },
    { id: 'diamond', name: 'Diamond', goal: 2000, art: null, glow: '#FFFFFF' },
  ] as Tier[],
};

/** Tiers that have art, in order. */
export const shownTiers = FILMS_LOGGED.tiers.filter((t) => t.art);

export function filmsLoggedProgress(entries: LogEntry[]) {
  const count = FILMS_LOGGED.count(entries);
  const earned = shownTiers.filter((t) => count >= t.goal);
  const next = shownTiers.find((t) => count < t.goal) ?? null;
  return { count, earned, next };
}

/** Total achievements earned, for Profile's stat row. */
export function achievementCount(entries: LogEntry[]) {
  return filmsLoggedProgress(entries).earned.length;
}
