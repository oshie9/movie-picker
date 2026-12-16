/**
 * Search module: forgiving film search shared by any page that finds films by title.
 * Pure matching rules live in match.ts; the TMDB lookups live in search.ts.
 */
export { searchFilms } from './search';
export { matchScore, normalize, fallbackQueries } from './match';
