/** How much the gut star rating counts against the detail sliders. */
export const GUT_WEIGHT = 0.7;

const half = (v: number) => {
  'worklet';
  return Math.min(5, Math.max(0.5, Math.round(v * 2) / 2));
};

/**
 * Final rating: 70% gut stars + 30% the average of the touched detail sliders, to the nearest half
 * star. `avg` 0 means no slider was touched (the stars stand as they are); `gut` 0 means no stars yet.
 */
export function blend(gut: number, avg: number) {
  'worklet';
  if (avg <= 0) return gut;
  if (gut <= 0) return half(avg);
  return half(GUT_WEIGHT * gut + (1 - GUT_WEIGHT) * avg);
}

/** Average of the touched scores (0 when none). */
export function average(a: number, b: number, c: number, d: number) {
  'worklet';
  let sum = 0;
  let n = 0;
  if (a > 0) { sum += a; n++; }
  if (b > 0) { sum += b; n++; }
  if (c > 0) { sum += c; n++; }
  if (d > 0) { sum += d; n++; }
  return n ? sum / n : 0;
}
