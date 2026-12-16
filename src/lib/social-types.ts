import type { LogStatus } from './types';

export type Profile = { id: string; name: string; friend_code: string };

export type LogRow = {
  user_id: string;
  imdb_id: string;
  title: string;
  year: string | null;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  runtime_minutes: number | null;
  status: LogStatus;
  rating: number | null;
  favorite: boolean;
  updated_at: string;
};

export type PartyStatus = 'lobby' | 'swiping' | 'done';

export type Party = {
  id: string;
  code: string;
  host_id: string;
  status: PartyStatus;
  mode: 'unseen' | 'custom';
  winner_imdb_id: string | null;
  created_at: string;
};

export type PartyMember = {
  party_id: string;
  user_id: string;
  counts_history: boolean;
  finished: boolean;
  profiles: { name: string } | null;
};

export type PartyFilm = {
  party_id: string;
  imdb_id: string;
  position: number;
  title: string;
  year: string | null;
  poster: string | null;
  backdrop: string | null;
  genres: string[];
  runtime_minutes: number | null;
  reason: string | null;
};

export type PartyVote = { user_id: string; imdb_id: string; liked: boolean };
