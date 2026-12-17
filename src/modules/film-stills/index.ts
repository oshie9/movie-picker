/** Stills gallery on film pages, with a full-screen viewer. Switch: Settings > Film Page. */
import { withSafety } from '@/modules/film-core';

import { StillsGallery as RawStillsGallery } from './stills-gallery';

export const StillsGallery = withSafety('StillsGallery', RawStillsGallery);
