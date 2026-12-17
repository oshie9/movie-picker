export type SearchResult = {
  imdbID: string;
  title: string;
  year: string;
  poster: string | null;
};

export type FilmDetails = {
  imdbID: string;
  title: string;
  year: string;
  rated: string | null;
  runtimeMinutes: number | null;
  genres: string[];
  director: string | null;
  /** Production countries, from OMDb ("United States, France"). */
  countries: string[];
  writer: string | null;
  actors: string[];
  /** IMDb's plot outline, served by OMDb. */
  logline: string | null;
  imdbRating: string | null;
  rottenTomatoes: string | null;
  /** Metacritic score out of 100 ("74"), from OMDb. Optional: older saved films don't have it. */
  metacritic?: string | null;
  poster: string | null;
  backdrop: string | null;
};

export type LogStatus = 'watched' | 'watchlist';

/** A written review on a log entry (Reviews module). `spoiler` blurs it for other people. */
export type Review = {
  text: string;
  spoiler: boolean;
  /** ISO timestamp of the last edit. */
  updatedAt: string;
};

/**
 * "Rate the details" scores (film-rating module). Each is 0.5 to 5 in half steps; a missing key
 * means that slider was never touched. `gut` is the star rating given before the blend, so the
 * final `rating` can be re-blended when a slider moves.
 */
export type RatingDetails = {
  gut: number | null;
  story?: number;
  acting?: number;
  cinematography?: number;
  sound?: number;
};

export type LogEntry = {
  imdbID: string;
  title: string;
  year: string;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  runtimeMinutes: number | null;
  status: LogStatus;
  /** 0.5 to 5 in half-star steps, or null when not rated. */
  rating: number | null;
  favorite: boolean;
  /** ISO timestamp of the last change. */
  updatedAt: string;
  /** ISO timestamp of when it was first marked watched. */
  watchedAt: string | null;
  /**
   * One ISO date per viewing, oldest first, so rewatches count. Older entries may not have it:
   * read it through `viewingsOf(entry)`, which falls back to `watchedAt`.
   */
  viewings?: string[];
  /** Saved for Profile (taste, passport, achievements). Missing on entries logged before Dec 2026. */
  director?: string | null;
  countries?: string[];
  /** Your written review, or missing/null when none. */
  review?: Review | null;
  /** Detail scores behind the rating, or missing/null when none. */
  details?: RatingDetails | null;
};
