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
  writer: string | null;
  actors: string[];
  /** IMDb's plot outline, served by OMDb. */
  logline: string | null;
  imdbRating: string | null;
  rottenTomatoes: string | null;
  poster: string | null;
  backdrop: string | null;
};

export type LogStatus = 'watched' | 'watchlist';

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
};
