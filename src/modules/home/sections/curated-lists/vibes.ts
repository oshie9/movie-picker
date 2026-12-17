import type { Theme } from '../../catalog';

/**
 * The Curated Lists pool. Each open of Discover shows 10 to 12 of these at random, each with a random
 * 15 to 40 films that fit the vibe (TMDB discover by genre / keyword, through the shared cache).
 * Add a vibe here and it joins the rotation. `tint` colours the card.
 * Genre ids: 28 Action, 12 Adventure, 16 Animation, 35 Comedy, 80 Crime, 18 Drama, 10751 Family,
 * 14 Fantasy, 27 Horror, 10402 Music, 9648 Mystery, 10749 Romance, 878 Sci-Fi, 53 Thriller, 10752 War, 37 Western.
 */
export type Vibe = Theme & { tint: string };

export const VIBES: Vibe[] = [
  { id: 'modern-westerns', title: 'Modern Westerns', genres: [37], tint: '#B5561C', extra: { 'primary_release_date.gte': '1990-01-01', 'vote_count.gte': '100' } },
  { id: 'mind-sci-fi', title: 'Mind-Bending Sci-Fi', keywords: ['time travel', 'alternate reality', 'time loop', 'artificial intelligence'], genres: [878], tint: '#2C6E8E' },
  { id: 'psych-thrillers', title: 'Psychological Thrillers', keywords: ['psychological thriller'], tint: '#4A4E69' },
  { id: 'cozy', title: 'Cozy Rainy-Day Films', genres: [35, 10749, 10751, 16], without: [27, 53, 80, 10752], tint: '#8A6A50', extra: { 'vote_average.gte': '7', 'with_runtime.lte': '125' } },
  { id: 'feel-good-classics', title: 'Feel-Good Classics', genres: [35, 10749, 10751], without: [27, 53, 80], tint: '#C9962E', extra: { 'primary_release_date.lte': '1995-12-31', 'vote_average.gte': '7' } },
  { id: 'heists', title: 'Heists and Cons', keywords: ['heist', 'con artist'], tint: '#2F7A55' },
  { id: 'neo-noir', title: 'Neo-Noir Nights', keywords: ['neo-noir'], tint: '#7A2E3A' },
  { id: 'space-epics', title: 'Space Epics', keywords: ['space travel', 'outer space', 'spaceship'], genres: [878], tint: '#1F3B73' },
  { id: 'coming-of-age', title: 'Coming of Age', keywords: ['coming of age'], tint: '#D06A4E' },
  { id: 'true-crime', title: 'True Crime Stories', keywords: ['based on true story'], genres: [80], tint: '#56585E' },
  { id: 'elevated-horror', title: 'Elevated Horror', genres: [27], tint: '#861B1B', extra: { 'vote_average.gte': '7', 'vote_count.gte': '500' } },
  { id: 'date-night', title: 'Date Night', genres: [10749], tint: '#B94E77', extra: { 'vote_average.gte': '7' } },
  { id: 'road-trips', title: 'Road Trips', keywords: ['road trip', 'road movie'], tint: '#A9772F' },
  { id: 'animated-wonders', title: 'Animated Wonders', genres: [16], tint: '#2E9A93', extra: { 'vote_average.gte': '7.5' } },
  { id: 'epic-adventures', title: 'Epic Adventures', genres: [12, 14], tint: '#5F4F8C', extra: { 'with_runtime.gte': '135' } },
  { id: 'twist-endings', title: 'Twist Endings', keywords: ['twist ending', 'plot twist'], tint: '#3B3F5C' },
  { id: 'survival', title: 'Against All Odds', keywords: ['survival'], tint: '#667334' },
  { id: 'courtroom', title: 'Courtroom Dramas', keywords: ['courtroom', 'trial'], genres: [18], tint: '#7A6650' },
  { id: 'war-stories', title: 'War Stories', genres: [10752], tint: '#56654A', extra: { 'vote_average.gte': '7' } },
  { id: 'eighties-action', title: 'Eighties Action', genres: [28], tint: '#C2414F', extra: { 'primary_release_date.gte': '1980-01-01', 'primary_release_date.lte': '1989-12-31' } },
  { id: 'cult-classics', title: 'Cult Classics', keywords: ['cult film'], tint: '#9C3D7A' },
  { id: 'revenge', title: 'Sweet Revenge', keywords: ['revenge'], genres: [28, 53], tint: '#8C2F2F' },
  { id: 'sports', title: 'Underdog Sports Stories', keywords: ['sports', 'boxing', 'underdog'], genres: [18], tint: '#2B7A3D' },
  { id: 'dystopia', title: 'Dystopian Futures', keywords: ['dystopia'], tint: '#4E5D6C' },
  { id: 'spies', title: 'Spies and Secrets', keywords: ['spy', 'espionage'], tint: '#2E4A62' },
  { id: 'musicals', title: 'Sing-Along Musicals', keywords: ['musical'], tint: '#C2417A' },
  { id: 'serial-killers', title: 'Hunting a Killer', keywords: ['serial killer'], genres: [80, 53], tint: '#5A2A2A' },
  { id: 'korean-thrillers', title: 'Korean Thrillers', genres: [53], tint: '#3D5A80', extra: { with_original_language: 'ko', 'vote_count.gte': '100' } },
  { id: 'nineties-comedy', title: 'Nineties Comedies', genres: [35], tint: '#D1802F', extra: { 'primary_release_date.gte': '1990-01-01', 'primary_release_date.lte': '1999-12-31', 'vote_count.gte': '300' } },
  { id: 'book-to-screen', title: 'From Page to Screen', keywords: ['based on novel or book'], genres: [18], tint: '#7D5A3C', extra: { 'vote_average.gte': '7' } },
  { id: 'small-town', title: 'Small-Town Secrets', keywords: ['small town'], genres: [9648, 53, 18], tint: '#5C6B4E' },
  { id: 'one-crazy-night', title: 'One Crazy Night', keywords: ['one night'], tint: '#6A3FA0' },
  { id: 'music-on-film', title: 'Music on Film', genres: [10402], tint: '#8752C9', extra: { 'vote_average.gte': '7' } },
];

export const vibeById = (id: string) => VIBES.find((v) => v.id === id);
