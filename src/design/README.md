# Design system (`@/design`)

One look and feel for every page. Mathieu's rule: Home, My Movies, Party, Search and Stats must feel
seamless in art style, fonts and feel. Build new UI from these pieces; don't hand-type sizes,
colours, springs or haptics.

| Piece | Use it for |
| --- | --- |
| `colors`, `space`, `radius`, `size`, `shadow` | All values. Extends `@/constants/theme`. `shadow.rim` + `colors.rim` = Party's lit card. |
| `type` | SF Pro text styles (no fontFamily, no DM Serif): `display`, `largeTitle`, `title1-3`, `headline`, `body`, `callout`, `subheadline`, `footnote`, `caption`, `eyebrow`, `button`, `number`. |
| `spring`, `timing`, `PRESS_SCALE` | Reanimated presets: `press`, `snappy`, `gentle`, `bouncy`; `page`, `quick`, `ambient`. |
| `haptics` | `select` (pills, menus, steps), `tap` (open something), `press` (button), `commit`, `thud`, `success`, `warning`. |
| `PressableScale` | Anything tappable: spring squeeze to 0.96 + haptic. |
| `Button`, `IconButton` | Pills, 50pt: `primary` (warm white), `accent` (amber, the one big go), `secondary`, `onArt`, `glass`, `plain`. Round glass icon button. |
| `ActionTile` | Contact-card style action: icon over a short label in a 58pt rounded tile; several share a row (film page Watched / Watchlist / Where to Watch / heart). Icon-only = square. |
| `GlassSurface` | Frosted dark glass with hairline edge. |
| `ListGroup`, `ListRow` | iOS inset-grouped lists and rows (search results, settings, setup). |
| `SectionHeader` | Row titles with eyebrow and amber See All. |
| `AmbientGlow` | Blurred artwork light behind a page. |
| `RatingsRow`, `ImdbBadge`, `TomatoIcon` | IMDb badge + score, RT Critics tomato + %. |
| `cachedJson`, `useCachedJson` | Stale-while-revalidate cache for TMDB/OMDb GETs: memory, then phone storage (`cache:` keys), then network; dedupes in-flight requests; strips api keys from storage keys. |
| `imageCache`, `prefetchImages` | `cachePolicy={imageCache}` on expo-image; prefetch posters about to show. |
| `Skeleton`, `SkeletonText`, `SkeletonPoster`, `SkeletonShelf`, `FadeInContent` | Breathing grey placeholders instead of spinners; fade real content in. |

Rules of thumb: one `primary` or `accent` button per screen; film titles use `TitleArt` from
`@/modules/home` (official logo, SF Pro fallback); dark ground is `colors.background`, cinematic
pages may use `colors.backgroundDeep`.

Gotcha: never put `PressableScale` (or anything with an array or animated style) inside
`<Link asChild>`. expo-router's Slot swaps the child's style for the Link's flattened one in release
builds (dev builds throw), so the element loses its size. Navigate with `router.push` in `onPress`.

Changes here are additive. When you change something, tell the My Movies, Party and Search threads.
