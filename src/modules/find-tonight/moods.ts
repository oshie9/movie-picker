import type { SFSymbol } from 'expo-symbols';

import type { Tone } from '@/modules/recs';

/**
 * The ten moods. Each one is TMDB genres to look in (and ones that never fit), plus the recs
 * engine's tone tags (recs/tones.ts) that a film's keywords should carry to really feel that way.
 * Pick up to two to blend them (blendMoods).
 */
export type MoodId = 'cozy' | 'feelgood' | 'funny' | 'romantic' | 'tense' | 'scary' | 'mind' | 'epic' | 'weird' | 'dark';
export type TimeId = 'short' | 'two' | 'any';
export type SourceId = 'anything' | 'watchlist' | 'rewatch';

export type Mood = {
  id: MoodId;
  label: string;
  icon: SFSymbol;
  /** The pill's own light when chosen. */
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

export const MAX_MOODS = 2;

export const MOODS: Mood[] = [
  { id: 'cozy', label: 'Cozy', icon: 'cup.and.saucer.fill', tint: '#FF9F5A', genres: ['Family', 'Comedy', 'Animation', 'Romance'], avoid: ['Horror', 'War', 'Thriller', 'Crime'], tones: ['heartfelt', 'playful', 'romantic'], clash: ['dark', 'eerie', 'tense'], phrase: 'A warm one for the sofa' },
  { id: 'feelgood', label: 'Feel-good', icon: 'sun.max.fill', tint: '#FFD60A', genres: ['Comedy', 'Music', 'Family', 'Romance', 'Animation'], avoid: ['Horror', 'War', 'Thriller', 'Crime'], tones: ['heartfelt', 'playful'], clash: ['dark', 'eerie', 'tense'], phrase: 'Leaves you smiling' },
  { id: 'funny', label: 'Funny', icon: 'face.smiling.inverse', tint: '#30D158', genres: ['Comedy'], avoid: ['Horror', 'War'], tones: ['playful'], clash: ['dark', 'eerie', 'slow'], phrase: 'Built for big laughs' },
  { id: 'romantic', label: 'Romantic', icon: 'heart.fill', tint: '#FF6FA8', genres: ['Romance', 'Drama', 'Comedy'], avoid: ['Horror', 'War'], tones: ['romantic', 'heartfelt'], clash: ['eerie'], phrase: 'Hearts on sleeves' },
  { id: 'tense', label: 'Tense', icon: 'bolt.fill', tint: '#5E5CE6', genres: ['Thriller', 'Crime', 'Mystery'], avoid: ['Family', 'Animation', 'Comedy'], tones: ['tense', 'dark'], clash: ['playful'], phrase: 'Edge-of-your-seat tension' },
  { id: 'scary', label: 'Scary', icon: 'eye.fill', tint: '#FF453A', genres: ['Horror'], avoid: ['Family', 'Animation'], tones: ['eerie', 'dark'], clash: ['playful', 'heartfelt'], phrase: 'Lights off for this one' },
  { id: 'mind', label: 'Mind-bending', icon: 'brain.head.profile', tint: '#BF5AF2', genres: ['Science Fiction', 'Mystery', 'Thriller'], avoid: ['Family', 'Animation', 'Romance'], tones: ['cerebral'], clash: ['playful'], phrase: 'Twisty, big ideas' },
  { id: 'epic', label: 'Epic', icon: 'mountain.2.fill', tint: '#64D2FF', genres: ['Adventure', 'War', 'History', 'Fantasy', 'Action'], avoid: ['Horror', 'Documentary'], tones: ['epic'], clash: [], phrase: 'Big-screen scale' },
  { id: 'weird', label: 'Weird', icon: 'hurricane', tint: '#2EE6A8', genres: ['Fantasy', 'Science Fiction', 'Comedy', 'Mystery'], avoid: ['Family', 'Documentary'], tones: ['cerebral', 'playful'], clash: [], phrase: 'Delightfully strange' },
  { id: 'dark', label: 'Dark', icon: 'moon.fill', tint: '#C9C6E0', genres: ['Crime', 'Drama', 'Thriller'], avoid: ['Family', 'Animation', 'Comedy', 'Music'], tones: ['dark', 'slow'], clash: ['playful', 'heartfelt'], phrase: 'Bleak, bold and gripping' },
];

export const moodById = (id: MoodId | null) => MOODS.find((m) => m.id === id) ?? null;
export const moodsByIds = (ids: MoodId[]) => ids.map(moodById).filter((m): m is Mood => !!m);
export const isMoodId = (id: unknown): id is MoodId => MOODS.some((m) => m.id === id);

/** A mood's genres and tones with whatever the other mood wants taken off its avoid / clash lists (Funny + Scary keeps horror comedies). */
export function relaxFor(m: Mood, other: Mood | null): Mood {
  if (!other) return m;
  return { ...m, avoid: m.avoid.filter((g) => !other.genres.includes(g)), clash: m.clash.filter((t) => !other.tones.includes(t)) };
}

export const TIMES: { id: TimeId; label: string; icon: SFSymbol }[] = [
  { id: 'any', label: 'Any length', icon: 'infinity' },
  { id: 'short', label: 'Under 90', icon: 'hare.fill' },
  { id: 'two', label: '~2 hrs', icon: 'clock.fill' },
];

export const SOURCES: { id: SourceId; label: string; icon: SFSymbol }[] = [
  { id: 'anything', label: 'Anything', icon: 'sparkles' },
  { id: 'watchlist', label: 'My Watchlist', icon: 'bookmark.fill' },
  { id: 'rewatch', label: 'Rewatch', icon: 'arrow.counterclockwise' },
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
