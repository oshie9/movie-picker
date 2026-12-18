/**
 * Discovery Queue (was Find Tonight; route /find). Pick up to two moods, then swipe an endless deck:
 * right to Watchlist, left to pass, up for Seen It, with Surprise Me. Also the Watchlist Roulette button
 * and Settings > Discovery Queue.
 * Imports only @/design, recs, film-core (plus the Add to List and Where to Watch openers).
 */
import { withSafety } from '@/modules/film-core';

import { DiscoveryQueueBubble as RawBubble } from './bubble';
import { FindTonightCard as RawCard } from './card';
import { WatchlistRouletteButton as RawRoulette } from './roulette-button';

export { DiscoveryQueueScreen, DiscoveryQueueScreen as FindTonightScreen } from './screen';
export const FindTonightCard = withSafety('FindTonightCard', RawCard);
/** The large glass bubble inside Discover's Pick of the Day hero. */
export const DiscoveryQueueBubble = withSafety('DiscoveryQueueBubble', RawBubble);
export const WatchlistRouletteButton = withSafety('WatchlistRouletteButton', RawRoulette);
export { FindTonightSettingsSection } from './settings-section';
export { FIND_TONIGHT_KV_KEYS, useFindTonightEnabled } from './settings';
