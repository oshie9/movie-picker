/** Small, fast seeded random numbers (mulberry32), so a refresh gives a new but stable-while-open order. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/**
 * Weighted random order (Efraimidis–Spirakis): heavier items tend to come first, but every open
 * gives a different mix. One pass plus a sort, so it is cheap even for a few hundred films.
 */
export function weightedShuffle<T>(items: T[], weight: (item: T, index: number) => number, random: () => number): T[] {
  return items
    .map((item, i) => ({ item, k: Math.pow(random(), 1 / Math.max(weight(item, i), 1e-6)) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.item);
}
