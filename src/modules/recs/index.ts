/**
 * Recs module: the shared recommendation engine (TMDB only). Used by Discover (Pick of the Day,
 * Made for You), the film page's More Like This, and Party's taste picks. Other code imports only from here.
 */
export { blendSeeds, moreLikeThis, recommendFromSeeds } from './engine';
export { filmKey } from './score';
export { getRecsSettings, RECS_SETTINGS_KEY, setRecsSetting, useRecsSettings, type RecsSettings } from './settings';
export { RecsSettingsSection } from './settings-section';
export type { Recommendation, RecFilm, RecOptions, SeedInput } from './types';
