/**
 * Pure text matching for forgiving film search. No network, no React, so it is easy to test.
 */

/** Lowercase, strip accents and punctuation, turn "&" into "and", collapse spaces. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Normalized with no spaces at all, so "spiderman", "spider man" and "Spider-Man" all match. */
export function compact(s: string): string {
  return normalize(s).replace(/ /g, '');
}

const dropThe = (s: string) => s.replace(/^the /, '');

/** Edit distance counting a swap of two neighbouring letters as one edit. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/** 0 to 1, where 1 is identical. */
export function similarity(a: string, b: string): number {
  const len = Math.max(a.length, b.length);
  return len ? 1 - editDistance(a, b) / len : 1;
}

/**
 * How well a typed query matches a film title, 0 to 1.
 * Handles typos, missing or extra spaces, a leading "The", and half-typed titles.
 */
export function matchScore(query: string, title: string): number {
  const qn = dropThe(normalize(query));
  const tn = dropThe(normalize(title));
  if (!qn || !tn) return 0;
  const qc = qn.replace(/ /g, '');
  const tc = tn.replace(/ /g, '');

  if (qc === tc) return 1;
  // Still typing: "interst" for "Interstellar".
  if (tc.startsWith(qc)) return 0.9 + 0.08 * (qc.length / tc.length);

  const whole = similarity(qc, tc);
  // Still typing with a typo: compare against the start of the title only.
  const prefix = qc.length >= 3 ? similarity(qc, tc.slice(0, qc.length)) * 0.88 : 0;

  // Word by word: each typed word close to some title word ("dark knigth" vs "The Dark Knight").
  const qWords = qn.split(' ');
  const tWords = tn.split(' ');
  let wordSum = 0;
  for (const w of qWords) {
    let best = 0;
    for (const t of tWords) {
      best = Math.max(best, similarity(w, t), t.startsWith(w) ? 0.9 : 0);
    }
    wordSum += best;
  }
  const coverage = Math.min(1, qWords.length / tWords.length);
  const words = (wordSum / qWords.length) * (0.8 + 0.2 * coverage) * 0.95;

  return Math.max(whole, prefix, words);
}

/**
 * Extra, looser searches to try when the exact one finds nothing good.
 * The search service only matches whole or half-typed words, so a typo anywhere hides the film.
 * Shorter pieces of the query get around that, and matchScore re-ranks what they find.
 */
export function fallbackQueries(query: string, max = 8): string[] {
  const q = normalize(query);
  const words = q.split(' ').filter(Boolean);
  const out: string[] = [];
  const add = (s: string) => {
    const t = s.trim();
    if (t.length >= 2 && t !== q && !out.includes(t)) out.push(t);
  };

  if (words.length > 1) add(words.join('')); // extra space: "spider man" -> "spiderman"
  // Drop one word at a time, so one misspelled word stops blocking the rest.
  if (words.length > 1) words.forEach((_, i) => add(words.filter((__, j) => j !== i).join(' ')));
  // Starts of words, so a typo near the end still finds it: "interstelar" -> "interst", "inter".
  const long = [...words].sort((a, b) => b.length - a.length).filter((w) => w.length >= 4).slice(0, 2);
  for (const w of long) {
    add(w.slice(0, Math.max(4, w.length - 3)));
    add(w.slice(0, Math.max(3, Math.ceil(w.length / 2))));
  }
  // Missing space in one long word: "darkknight" -> try the first half as its own word.
  if (words.length === 1 && words[0].length >= 8) add(words[0].slice(0, 4));
  return out.slice(0, max);
}
