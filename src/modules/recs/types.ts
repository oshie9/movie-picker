/** A film as the engine hands it out. Same fields as Home's TmdbFilm, so Discover rows can use it as is. */
export type RecFilm = {
  tmdbId: number;
  title: string;
  year: string;
  /** w342 poster URL. */
  poster: string | null;
  /** TMDB file path, for callers that want another size (Party uses w500). */
  posterPath: string | null;
  backdrop: string | null;
  genres: string[];
  overview: string;
  voteAverage: number;
  voteCount: number;
};

export type Credit = { id: number; name: string };

/** Everything the engine knows about one film, from a single TMDB call (cached 30 days). */
export type FilmProfile = RecFilm & {
  language: string;
  /** TMDB collection (franchise) id, to tell a film's own sequels from unrelated ones. */
  collection: number | null;
  directors: Credit[];
  /** Top-billed cast, in billing order. */
  cast: Credit[];
  keywords: Credit[];
  /** TMDB "people who liked this also liked" ids, best first. */
  recs: RecFilm[];
  /** TMDB "similar" (shared keywords and genres) ids, best first. */
  similar: RecFilm[];
};

/** One film you pick recommendations from. Negative weight means "less like this". */
export type SeedInput = {
  tmdbId?: number | null;
  imdbID?: string | null;
  title: string;
  /** Default 1. A 5 star favourite is around 3, a 2 star film around -0.75. */
  weight?: number;
  /** "loved" or "liked", for the "Because you loved X" line. Default "loved". */
  verb?: 'loved' | 'liked';
};

/** Why a film scored: each part's points against its best seed. */
export type ScoreParts = {
  director: number;
  keywords: number;
  cast: number;
  genres: number;
  era: number;
  tone: number;
  tmdb: number;
  quality: number;
};

export type Recommendation = RecFilm & {
  score: number;
  /** Up to two reasons: "Same director, slow-burn tone". */
  reason: string;
  /** One short reason for a poster caption: "Same director". */
  shortReason: string;
  /** For taste rows: "Because you loved Ex Machina", "From the director of Arrival", "Because you loved Her and Arrival". */
  tasteReason: string;
  /** The seeds that pointed here, strongest first. */
  because: { tmdbId: number; title: string }[];
  parts: ScoreParts;
};

export type RecOptions = {
  /** How many results you want (default 20). */
  limit?: number;
  /** Films to leave out (already seen, hidden). Checked by TMDB id and by title + year. */
  exclude?: { tmdbIds?: Set<number>; keys?: Set<string> };
  /** How many candidates get a full profile fetch (default limit * 2, max 48). More = better, slower first time. */
  depth?: number;
};
