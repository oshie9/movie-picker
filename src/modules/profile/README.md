# Profile module

Owns the **Profile** tab (it replaced the Stats tab): banner from any film's backdrop, photo, name,
bio, stat row and the Top 5 (#1 in the centre). Sheets: Edit Profile, Top 5 editor, and one picker
(`/profile/pick?mode=banner` or `?mode=favourite&slot=N`) with search.

- Profile data is local, kv key `profile:v1` (`store.ts`). The account name (from `@/lib/account`) wins over the local name.
- Reads the shared log; writes only through `enrich` (backfills director and countries for old entries).
- Stat row: `stats.ts`. Rewatches count (via `viewingsOf`).
- The old Stats page (module `@/modules/stats`) opens from the Stats row, route `/stats`.

Data foundation for later phases (achievements, rewatch shelf, taste DNA, passport, collections,
share card): every `LogEntry` has `viewings` (one ISO date per viewing), `director`, `countries`
and `genres`. Read viewings through `viewingsOf(entry)`; entries from before Dec 2026 fall back to `watchedAt`.
