import { viewingsOf } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Most common value and its count, or null. */
function top(counts: Map<string, number>) {
  let best: [string, number] | null = null;
  counts.forEach((n, k) => { if (!best || n > best[1]) best = [k, n]; });
  return best as [string, number] | null;
}
const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

/** Most days in a row with at least one viewing. */
function longestStreak(dates: string[]) {
  const days = [...new Set(dates.map((d) => d.slice(0, 10)))].sort();
  let best = 0;
  let run = 0;
  let prev = 0;
  for (const d of days) {
    const t = Date.parse(`${d}T00:00:00Z`);
    run = t - prev === 86_400_000 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}

/** Everything Profile shows: the stat row, the Stats section and Recently Logged. Rewatches count. */
export function profileStats(entries: LogEntry[]) {
  const watched = entries.filter((e) => e.status === 'watched');
  const rated = watched.filter((e) => e.rating != null);
  const avg = rated.length ? rated.reduce((s, e) => s + (e.rating ?? 0), 0) / rated.length : null;
  const dates = watched.flatMap(viewingsOf);
  const minutes = watched.reduce((s, e) => s + (e.runtimeMinutes ?? 0) * viewingsOf(e).length, 0);
  const year = String(new Date().getFullYear());

  const genres = new Map<string, number>();
  const directors = new Map<string, number>();
  const decades = new Map<string, number>();
  const countries = new Set<string>();
  watched.forEach((e) => {
    e.genres.forEach((g) => bump(genres, g));
    e.director?.split(', ').forEach((d) => bump(directors, d));
    e.countries?.forEach((c) => countries.add(c));
    const y = parseInt(e.year, 10);
    if (Number.isFinite(y)) bump(decades, `${Math.floor(y / 10) * 10}s`);
  });
  const months = new Map<string, number>();
  dates.forEach((d) => bump(months, d.slice(0, 7)));
  const busy = top(months);

  const lastSeen = (e: LogEntry) => viewingsOf(e).at(-1) ?? e.updatedAt;
  return {
    films: watched.length,
    viewings: dates.length,
    rewatches: dates.length - watched.filter((e) => viewingsOf(e).length).length,
    avg,
    hours: Math.round(minutes / 60),
    thisYear: dates.filter((d) => d.startsWith(year)).length,
    reviews: entries.filter((e) => e.review?.text).length,
    fiveStars: rated.filter((e) => e.rating === 5).length,
    favouriteGenre: top(genres),
    topGenres: [...genres.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    topDirector: top(directors),
    topDecade: top(decades),
    countries: countries.size,
    longestStreak: longestStreak(dates),
    busiestMonth: busy ? { label: `${MONTHS[Number(busy[0].slice(5, 7)) - 1]} ${busy[0].slice(0, 4)}`, count: busy[1] } : null,
    spread: Array.from({ length: 10 }, (_, i) => rated.filter((e) => e.rating === (i + 1) / 2).length),
    recent: [...watched].sort((a, b) => lastSeen(b).localeCompare(lastSeen(a))).slice(0, 5).map((e) => ({ entry: e, date: lastSeen(e) })),
  };
}

export type ProfileStats = ReturnType<typeof profileStats>;
