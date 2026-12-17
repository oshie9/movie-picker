/** Film rating card: tap or slide across the stars, rolling number, release and 5 star effects. */
import { withSafety } from '@/modules/film-core';

import { RatingCard as RawRatingCard } from './rating-card';

export const RatingCard = withSafety('RatingCard', RawRatingCard);
