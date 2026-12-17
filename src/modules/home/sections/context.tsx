import { createContext, useContext } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import type { Mood } from '../moods';
import type { HomeFeed } from '../use-home-feed';

/** What every Discover section can read: the shared feed, this open's seed, scroll and mood. */
export type DiscoverState = {
  feed: HomeFeed;
  /** New on every open and pull to refresh. */
  seed: number;
  scrollY: SharedValue<number>;
  mood: Mood | null;
  setMood: (m: Mood | null) => void;
  /** Ids of the sections switched on, so sections can avoid repeating each other. */
  enabled: Set<string>;
};

export const DiscoverContext = createContext<DiscoverState | null>(null);

export function useDiscover(): DiscoverState {
  const ctx = useContext(DiscoverContext);
  if (!ctx) throw new Error('useDiscover outside Discover');
  return ctx;
}
