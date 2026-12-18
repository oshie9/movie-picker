import type { SFSymbol } from 'expo-symbols';

import type { Tone } from '@/modules/recs';

/**
 * The eight moods. Each one is TMDB genres to look in (and ones that never fit), plus the recs
 * engine's tone tags (recs/tones.ts) that a film's keywords should carry to really feel that way.
 */
export type MoodId = 'cozy' | 'tense' | 'laugh' | 'cry' | 'mind' | 'epic' | 'feelgood' | 'scary';
export type TimeId = 'short' | 'two' | 'any';
export type SourceId = 'anything' | 'watchlist' | 'rewatch';

export type Mood = {
  id: MoodId;
  label: string;
  icon: SFSymbol;
  /** The chip's light when chosen. */
  tint: string;
  /** Genres that fit (TMDB names). The first one is the strongest. */
  genres: string[];
  /** Genres that never fit this mood. */
  avoid: string[];
  tones: Tone[];
  /** Tones that pull against it (a dark, eerie film is not cozy). */
  clash: Tone[];
  /** For the "why this" line when the engine has no reason of its own. */
  phrase: string;
};

export const MOODS: Mood[] = [
  { id: 'cozy', label: 'Cozy', icon: 'cup.and.saucer.fill', tint: '#F5B83D', genres: ['Comedy', 'Romance', 'Family', 'Animation'], avoid: ['Horror', 'War', 'Thriller', 'Crime'], tones: ['heartfelt', 'playful', 'romantic'], clash: ['dark', 'eerie', 'tense'], phrase: 'A warm one for the sofa' },
  { id: 'tense', label: 'Tense', icon: 'bolt.fill', tint: '#FF6B5A', genres: ['Thriller', 'Crime', 'Mystery'], avoid: ['Family', 'Animation', 'Comedy'], tones: ['tense', 'dark'], clash: ['playful'], phrase: 'Edge-of-your-seat tension' },
  { id: 'laugh', label: 'Laugh', icon: 'face.smiling.inverse', tint: '#FFD60A', genres: ['Comedy'], avoid: ['Horror', 'War'], tones: ['playful'], clash: ['dark', 'eerie', 'slow'], phrase: 'Built for big laughs' },
  { id: 'cry', label: 'Cry', icon: 'drop.fill', tint: '#64D2FF', genres: ['Drama', 'Romance', 'War'], avoid: ['Horror', 'Comedy', 'Animation'], tones: ['heartfelt', 'slow', 'romantic'], clash: ['playful'], phrase: 'Bring tissues' },
  { id: 'mind', label: 'Mind-bending', icon: 'brain.head.profile', tint: '#BF5AF2', genres: ['Science Fiction', 'Mystery', 'Thriller'], avoid: ['Family', 'Animation', 'Romance'], tones: ['cerebral'], clash: ['playful'], phrase: 'Twisty, big ideas' },
  { id: 'epic', label: 'Epic', icon: 'mountain.2.fill', tint: '#FF9F0A', genres: ['Adventure', 'War', 'History', 'Fantasy', 'Action'], avoid: ['Horror', 'Documentary'], tones: ['epic'], clash: [], phrase: 'Big-screen scale' },
  { id: 'feelgood', label: 'Feel-good', icon: 'sun.max.fill', tint: '#FFD479', genres: ['Comedy', 'Family', 'Music', 'Romance', 'Animation'], avoid: ['Horror', 'War', 'Thriller', 'Crime'], tones: ['heartfelt', 'playful'], clash: ['dark', 'eerie', 'tense'], phrase: 'Leaves you smiling' },
  { id: 'scary', label: 'Scary', icon: 'eye.fill', tint: '#FF453A', genres: ['Horror'], avoid: ['Family', 'Animation'], tones: ['eerie', 'dark'], clash: ['playful', 'heartfelt'], phrase: 'Lights off for this one' },
];

export const moodById = (id: MoodId | null) => MOODS.find((m) => m.id === id) ?? null;

export const TIMES: { id: TimeId; label: string; icon: SFSymbol }[] = [
  { id: 'short', label: 'Under 90', icon: 'hare.fill' },
  { id: 'two', label: '~2 hrs', icon: 'clock.fill' },
  { id: 'any', label: 'Any', icon: 'infinity' },
];

export const SOURCES: { id: SourceId; label: string; icon: SFSymbol }[] = [
  { id: 'anything', label: 'Anything', icon: 'sparkles' },
  { id: 'watchlist', label: 'My Watchlist', icon: 'bookmark.fill' },
  { id: 'rewatch', label: 'Rewatch Something I Loved', icon: 'arrow.counterclockwise' },
];

/** TMDB's movie genre ids (stable for years). */
export const GENRE_IDS: Record<string, number> = {
  Action: 28, Adventure: 12, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18, Family: 10751,
  Fantasy: 14, History: 36, Horror: 27, Music: 10402, Mystery: 9648, Romance: 10749, 'Science Fiction': 878,
  Thriller: 53, War: 10752, Western: 37,
};

/** The log keeps OMDb genre names; these are the ones that differ from TMDB's. */
const ALIASES: Record<string, string> = { 'Sci-Fi': 'Science Fiction', Musical: 'Music', Biography: 'History' };
export const normGenre = (g: string) => ALIASES[g.trim()] ?? g.trim();
