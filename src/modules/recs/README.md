# Recs (recommendation engine)

One engine for every "you might also like" in the app. TMDB only, cached through `@/design`'s `cachedJson`
(film profiles 30 days, trimmed before storing; failures never cached; at most 6 requests at once).

- `recommendFromSeeds(seeds, { limit, depth, exclude })`: ranked films for one or more weighted seeds.
- `moreLikeThis({ tmdbId | imdbID })`: the film page row.
- `blendSeeds(seeds)`: for the Taste Seeds picker; films several seeds point to rank higher.

Each result has `reason` ("Same director, slow-burn tone"), `shortReason` ("Same director") and
`tasteReason` ("Because you loved Ex Machina"). Scoring lives in `score.ts` (pure), tone tags in `tones.ts`.

Consumers and their switches (Settings > Smarter Recommendations, kv `recs:settings:v1`):
Pick of the Day and Made for You (`home/sections/use-smart-taste.ts`), More Like This (`home/more-like-this.tsx`),
Party taste picks (`party/local/deck.ts`). Each falls back to its older weighting when off or when the engine fails.
