# Profile module

Owns the **Profile** tab (it replaced the Stats tab): banner from any film's backdrop, photo, name,
bio, stat row and Favourites (1–5 films, crowned one centred with a halo). Sheets: Edit Profile, Favourites editor, and one picker
(`/profile/pick?mode=banner` or `?mode=favourite&slot=N`) with search.

- Profile data is local, kv key `profile:v1` (`store.ts`). The account name (from `@/lib/account`) wins over the local name.
- Reads the shared log; writes only through `enrich` (backfills director and countries for old entries).
- Stat row: `stats.ts`. Rewatches count (via `viewingsOf`).
- Page order: banner (25% of screen), you + stat row (Films Watched, Average Rating, Watch Time, Achievements), Favourites, Recently Logged, Achievements (empty for now), Stats (grouped lists, `sections.tsx`).
- Accent is the app-wide `colors.accent`. Name slides into a glass top bar on scroll; Share at top right.
- The old Stats module (`@/modules/stats`, route `/stats`) is no longer linked; Profile's Stats section replaced it.

Data foundation for later phases (achievements, rewatch shelf, taste DNA, passport, collections,
share card): every `LogEntry` has `viewings` (one ISO date per viewing), `director`, `countries`
and `genres`. Read viewings through `viewingsOf(entry)`; entries from before Dec 2026 fall back to `watchedAt`.
