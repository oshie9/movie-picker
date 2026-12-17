# My Movies module

Owns the **My Movies** tab (3-column poster grid, All / Watched / Watchlist / Favorites pills,
sort menu, poster info settings) and the **Search** tab screen used to find and log films.

- Route files `src/app/(tabs)/library.tsx` and `src/app/(tabs)/search/` only re-export screens from here.
- `sort-menu.tsx` is a native SwiftUI menu (`@expo/ui`); the choice is saved with the other settings.
- Settings appear on the Settings page (`src/modules/settings/screen.tsx`, gear on Profile) through `MyMoviesSettingsSection`.
- Saved on the device under keys starting `my-movies:` (settings, cached IMDb ratings).
- Never wrap a tile in `<Link asChild>`: in release builds expo-router replaces the child's style with the Link's own, so tiles lose their size. Use `router.push` in `onPress`.
- `guarded-screen.tsx` wraps the page in an error boundary so a crash shows a message, not a blank page.
- Styled with the shared design system (`@/design`): type scale, colors, PressableScale, haptics, ListGroup.
- Reads the shared log (`@/lib/store`), account (`@/lib/account`), and OMDb (`@/lib/api`); never writes to them.
- No stats on this page; stats live on the Stats tab.
- The title scrolls with the grid; `backdrop.tsx` is a blurred glow from your latest film that stretches when you pull down.

Change files here freely. Do not edit other pages from this module.

## Movies page (PR from 2026-12-17)
- Tabs: Watched, Favourites, Watchlist. Watchlist is its own list (never in the other tabs). `SHOW_ALL` in `filter-pills.tsx` brings All back.
- Filter menu (`sort-menu.tsx`): sort keys and order, plus Genre and Decade from your own log. An active refinement shows as an amber pill you tap to clear.
- Pinch the grid (`screen.tsx`): list, large (2), regular (3), compact (4). Each step gives a select haptic and a quick fade; the size is saved.
- Quick log (`quick-log.tsx`): the + button opens an iOS page sheet to search, rate (the film page's RatingCard), mark watched or add to the watchlist.
- Scrolling: TMDB image sizes matched to the cell (`sized`), memory+disk image cache, tuned FlatList windowing.
