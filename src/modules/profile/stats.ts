import { viewingsOf } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

/** The numbers in the Profile stat row. Rewatches count toward watch time and "this year". */
export function profileStats(entries: LogEntry[]) {
  const watched = entries.filter((e) => e.status === 'watched');
  const rated = watched.filter((e) => e.rating != null);
  const avg = rated.length ? rated.reduce((s, e) => s + (e.rating ?? 0), 0) / rated.length : null;
  const minutes = watched.reduce((s, e) => s + (e.runtimeMinutes ?? 0) * viewingsOf(e).length, 0);
  const year = String(new Date().getFullYear());
  const thisYear = watched.reduce((s, e) => s + viewingsOf(e).filter((d) => d.startsWith(year)).length, 0);
  return { films: watched.length, avg, hours: Math.round(minutes / 60), thisYear };
}
