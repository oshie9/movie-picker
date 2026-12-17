/** Cast & Crew: the faces row on film pages and the person page it opens. Switch: Settings > Film Page. */
import { withSafety } from '@/modules/film-core';

import { CastRow as RawCastRow } from './cast-row';

export const CastRow = withSafety('CastRow', RawCastRow);
export { PersonScreen } from './person-screen';
