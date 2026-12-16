# Stats module

Owns the **Stats** tab: watch-count tiles, top genres and the rating spread, under a stretchy
backdrop of your highest-rated film. Reads the shared log (`@/lib/store`); never writes to it.

Route file `src/app/stats.tsx` (opened from the Profile tab's Stats row) only wraps `StatsScreen`.
Change files here freely. Do not edit other pages from this module.
