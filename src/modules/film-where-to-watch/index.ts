/**
 * Where to Watch: the film page tile and the Stream / Rent / Buy sheet (TMDB watch providers, data
 * by JustWatch), with a region switcher. Imports only film-core and @/design.
 * Switch: Settings > Film Page > Where to Watch. `openWhereToWatch` returns false when off.
 */
import { withSafety } from '@/modules/film-core';

import { WhereToWatchHost as RawHost } from './sheet';
import { WhereToWatchTile as RawTile } from './tile';

export const WhereToWatchTile = withSafety('WhereToWatchTile', RawTile);
export const WhereToWatchHost = withSafety('WhereToWatchHost', RawHost);
export { openWhereToWatch } from './sheet';
export type { WatchTarget } from './data';
