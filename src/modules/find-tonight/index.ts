/**
 * Find Tonight: the "can't decide" flow (route /find). Mood, time and source, then three picks as a
 * Wallet stack, with Surprise Me. Also the Watchlist Roulette button and Settings > Find Tonight.
 * Imports only @/design, recs, film-core (plus the Add to List and Where to Watch openers).
 */
import { withSafety } from '@/modules/film-core';

import { FindTonightCard as RawCard } from './card';
import { WatchlistRouletteButton as RawRoulette } from './roulette-button';

export { FindTonightScreen } from './screen';
export const FindTonightCard = withSafety('FindTonightCard', RawCard);
export const WatchlistRouletteButton = withSafety('WatchlistRouletteButton', RawRoulette);
export { FindTonightSettingsSection } from './settings-section';
export { FIND_TONIGHT_KV_KEYS, useFindTonightEnabled } from './settings';
