import type { LogEntry } from '@/lib/types';
import { startPartyWithFilms, type DeckFilm } from '@/modules/party';

import type { FeedFilm } from './use-home-feed';

export type PartyFilm = DeckFilm;

export const fromFeed = (f: FeedFilm): PartyFilm => ({
  key: `tmdb:${f.tmdbId}`, title: f.title, year: f.year || null, poster: f.poster, backdrop: f.backdrop,
  genres: f.genres, overview: f.overview || null, tmdbId: f.tmdbId,
  reason: f.because ? `Because you liked ${f.because.title}` : null,
});

export const fromLog = (e: LogEntry): PartyFilm => ({
  key: `imdb:${e.imdbID}`, title: e.title, year: e.year || null, poster: e.poster, backdrop: e.backdrop,
  genres: e.genres, imdbID: e.imdbID, reason: e.status === 'watchlist' ? 'On your watchlist' : null,
});

/** Starts a pass-the-phone party with these films. Uses the Party module's own entry point. */
export function launchParty(title: string, films: PartyFilm[]) {
  if (films.length) startPartyWithFilms(films, title);
}
