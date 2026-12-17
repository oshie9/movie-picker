/**
 * Tone tags read from TMDB keywords, so the engine can match how a film feels and not only its genre
 * (what makes Apple TV's "You Might Also Like" feel curated). TMDB now tags many films with mood
 * keywords ("suspenseful", "cerebral", "melancholy"); older films still carry descriptive ones
 * ("neo-noir", "surrealism"). Each tone lists keyword fragments that count towards it.
 */
export type Tone = 'slow' | 'dark' | 'tense' | 'cerebral' | 'heartfelt' | 'playful' | 'epic' | 'romantic' | 'eerie';

export const TONES: Record<Tone, { label: string; words: string[] }> = {
  slow: { label: 'slow-burn tone', words: ['slow burn', 'meditative', 'contemplative', 'melancholy', 'melancholic', 'atmospheric', 'minimalis', 'quiet', 'introspect'] },
  dark: { label: 'dark tone', words: ['dark', 'bleak', 'grim', 'disturbing', 'noir', 'nihilis', 'gritty', 'ominous', 'violent', 'brutal'] },
  tense: { label: 'gripping tension', words: ['suspense', 'tense', 'intense', 'gripping', 'thrilling', 'paranoi', 'cat and mouse', 'race against time'] },
  cerebral: { label: 'mind-bending ideas', words: ['cerebral', 'mind-bend', 'mindbend', 'thought-provoking', 'philosoph', 'existential', 'surreal', 'nonlinear', 'consciousness'] },
  heartfelt: { label: 'heartfelt tone', words: ['heartfelt', 'hopeful', 'inspirational', 'inspiring', 'touching', 'sentimental', 'bittersweet', 'tearjerker', 'heartwarming', 'uplifting', 'feel-good', 'coming of age', 'compassionate'] },
  playful: { label: 'playful tone', words: ['whimsical', 'quirky', 'playful', 'lighthearted', 'absurd', 'witty', 'satire', 'parody', 'dark comedy', 'comedic', 'hilarious', 'amused', 'farce'] },
  epic: { label: 'epic scale', words: ['epic', 'spectacle', 'awestruck', 'sweeping', 'space opera', 'grand', 'war epic', 'saga'] },
  romantic: { label: 'romantic streak', words: ['romantic', 'love affair', 'first love', 'lovers', 'star-crossed', 'love triangle'] },
  eerie: { label: 'eerie atmosphere', words: ['eerie', 'unsettling', 'creepy', 'dread', 'haunting', 'folk horror', 'psychological horror', 'uncanny', 'isolation'] },
};

const ALL = Object.entries(TONES) as [Tone, { label: string; words: string[] }][];

/** The tones a film's keywords point to. */
export function tonesOf(keywords: { name: string }[]): Set<Tone> {
  const out = new Set<Tone>();
  for (const k of keywords) {
    const name = k.name.toLowerCase();
    for (const [tone, def] of ALL) if (def.words.some((w) => name.includes(w))) out.add(tone);
  }
  return out;
}

/**
 * Keywords that say little about a film's taste (where it's set, how it was made, credits stingers).
 * They still count, at a fraction of the weight, and never show up in a reason line.
 */
export const GENERIC_KEYWORDS = new Set([
  'based on novel or book', 'based on comic', 'based on true story', 'based on short story', 'based on play or musical',
  'woman director', 'duringcreditsstinger', 'aftercreditsstinger', 'sequel', 'prequel', 'remake', 'independent film',
  'biography', 'new york city', 'los angeles, california', 'london, england', 'paris, france', 'murder', 'friendship',
  'love', 'family', 'husband wife relationship', 'father son relationship', 'mother daughter relationship',
  'father daughter relationship', 'mother son relationship', 'death', 'police', 'sex', 'nudity', 'violence', 'money',
  'small town', 'live action and animation', '3d', 'imax', 'anime', 'female protagonist', 'male protagonist',
  'adult animation', 'christmas', 'suspenseful', 'dramatic', 'intense', 'tense', 'serious', 'thoughtful', 'admiring',
  'excited', 'amused', 'hopeful', 'cerebral', 'inspirational', 'melancholy', 'sentimental', 'awestruck',
]);

/** A keyword that describes a mood rather than a subject: counted through tone, never shown as "also about". */
export const isToneKeyword = (name: string) => {
  const n = name.toLowerCase();
  return ALL.some(([, def]) => def.words.some((w) => n.includes(w)));
};
