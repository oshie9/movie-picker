/**
 * Search module: forgiving film search shared by any page that finds films by title.
 * Pure matching rules live in match.ts; the TMDB lookups live in search.ts.
 */
export { SearchErrorBoundary } from './error-boundary';
export { isOfflineError, OfflineError, peekSearch, searchFilms } from './search';
export { searchPeople, type PersonResult } from './people';
export { matchScore, normalize, fallbackQueries } from './match';
