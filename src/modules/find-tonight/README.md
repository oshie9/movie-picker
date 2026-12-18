# Discovery Queue (was Find Tonight)

Route `/find` (rises full screen, swipe down from the top edge to close; a pushed screen so Details can open
the film page on top and come back). `/find?source=watchlist` = Watchlist Roulette, straight onto the queue.

1. Moods (`moods.ts`): 10 glass pills (`chip.tsx`, `pill`), each glows in its own tint. Pick up to 2 to blend
   (a third replaces the oldest). Nothing navigates until **Go** (warm-white, dimmed until a mood is on).
   **Any Mood** beside it swipes on taste alone.
2. Queue (`deck.tsx`): poster card deck. Right = Watchlist, left = pass, up = Seen It; Party-style springs and a
   haptic per choice. Tap = Details. Surprise Me (`reel.tsx`) picks from the next 8 and brings it to the front.
   Length / source are small pills at the top (`filters.tsx`) that refresh the queue.

`engine.ts` `openQueue(query, log, skip)` returns a source served in batches of 8 (topped up below 5 waiting;
the next 3 posters and facts are preloaded). Anything = recs (seeded by 4★+/hearted, 7 s patience) + TMDB discover
pool for the moods, more pool pages read as it runs low; Watchlist / Rewatch = weighted-random over the log.
Blends: `blendFit` scores each mood with the other's avoid list relaxed. TMDB only.

Settings > Discovery Queue (kv `find-tonight:settings:v1`); last moods/time/source in `find-tonight:last:v1`
(old single-mood saves are migrated on read). Both backed up. `stack.tsx` (old Wallet stack) is kept, unused.
Imports only @/design, recs, film-core, plus @/lib store/types.
