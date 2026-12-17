import Storage from 'expo-sqlite/kv-store';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { useLog } from '@/lib/store';

import { filmKey } from '../../recommend';
import type { FeedFilm } from '../../use-home-feed';
import { useDiscover } from '../context';
import { choosePickOfTheDay, dayKey, tasteRanked } from '../engine';
import { useSmartTaste } from '../use-smart-taste';

/**
 * Today's pick, saved so it stays the same all day (and across restarts). Swaps only if you watch it.
 * v2: picked by the recommendation engine (a new key so today's pick comes from it straight away).
 */
const KEY = 'home:pick-of-day:v2';
type Saved = { day: string; film: FeedFilm };

let saved: Saved | null = null;
try {
  const raw = Storage.getItemSync(KEY);
  if (raw) saved = JSON.parse(raw);
} catch { /* none yet */ }
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function save(next: Saved) {
  saved = next;
  try { Storage.setItemSync(KEY, JSON.stringify(next)); } catch { /* memory only */ }
  listeners.forEach((fn) => fn());
}

/** Today's Pick of the Day film id, so other sections (Made for You) don't repeat it. */
export function useTodayPickId(): number | null {
  const s = useSyncExternalStore(subscribe, () => saved, () => saved);
  return s?.day === dayKey() ? s.film.tmdbId : null;
}

export function usePickOfTheDay(): { film: FeedFilm | null; loading: boolean } {
  const { feed } = useDiscover();
  const { entries } = useLog();
  const stored = useSyncExternalStore(subscribe, () => saved, () => saved);
  const watched = useMemo(
    () => new Set(entries.filter((e) => e.status === 'watched').map((e) => filmKey(e.title, e.year))),
    [entries],
  );
  const day = dayKey();
  const smart = useSmartTaste('pickOfTheDay');
  const kept = stored?.day === day && !watched.has(filmKey(stored.film.title, stored.film.year)) ? stored.film : null;
  // The engine's list as soon as it's ready; the older ranking only once the engine is off, failed or too slow.
  const waiting = smart.films ? false : feed.loading || smart.loading;
  const fresh = kept || waiting
    ? null
    : choosePickOfTheDay(tasteRanked(feed, smart.films).filter((f) => !watched.has(filmKey(f.title, f.year))), day);

  useEffect(() => {
    if (fresh) save({ day, film: fresh });
  }, [fresh, day]);

  return { film: kept ?? fresh, loading: !kept && waiting };
}
