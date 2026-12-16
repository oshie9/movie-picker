# My Movies module

Owns the **My Movies** tab: the 3-column poster grid, the All / Watched / Watchlist / Favorites
pills, the search-to-log flow, and the poster info settings.

- Route file `src/app/(tabs)/library.tsx` only re-exports `MyMoviesScreen`.
- Settings appear on `src/app/settings.tsx` through `MyMoviesSettingsSection`.
- Saved on the device under keys starting `my-movies:` (settings, cached IMDb ratings).
- Reads the shared log (`@/lib/store`), account (`@/lib/account`), and OMDb (`@/lib/api`); never writes to them.
- No stats on this page; stats live on the Stats tab.
- The title scrolls with the grid; `backdrop.tsx` is a blurred glow from your latest film that stretches when you pull down.

Change files here freely. Do not edit other pages from this module.
