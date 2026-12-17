/** Film trailer: the glass "▶ Trailer" pill and its full-screen player. Switch: Settings > Film Page. */
import { withSafety } from '@/modules/film-core';

import { TrailerPill as RawTrailerPill } from './trailer-pill';

export const TrailerPill = withSafety('TrailerPill', RawTrailerPill);
