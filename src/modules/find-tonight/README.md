# Find Tonight

The "can't decide" flow. Route `/find` (rises full screen, swipe down to close; a pushed screen so
Details can open the film page on top and come back). `/find?source=watchlist` = Watchlist Roulette.

1. Mood: 8 glass chips (`moods.ts`: TMDB genres + recs tone tags), or Any Mood.
2. Time (Under 90 / ~2 hrs / Any) and source (Anything / My Watchlist / Rewatch Something I Loved).
3. Result: Wallet stack of picks (`stack.tsx`), swipe or Not This One for the next, Surprise Me (`reel.tsx`).

`engine.ts`: Anything = recs engine (seeded by your 4★+/hearted films, 7 s patience) blended with TMDB's
popular-by-mood pool (also the fallback), scored on mood, runtime fit, taste, quality. Watchlist and
Rewatch are weighted roulettes. TMDB only; runtime/logline via `facts.ts` (same call as Discover's filmFacts()).

Entry points: Discover section `find-tonight` (under Pick of the Day), Watchlist Roulette button on Movies > Watchlist.
Settings > Find Tonight (kv `find-tonight:settings:v1`); last choices in `find-tonight:last:v1`. Both backed up.
Imports only @/design, recs, film-core, plus openAddToList / openWhereToWatch.
