# Home module

## Discover sections (PR: Discover as modular sections)

Discover is a list of independent sections in `sections/registry.ts`, top to bottom:
SeenIt header (wordmark, "Find your next movie", glass search), Mood Row (off by default),
Pick of the Day, Made for You, Curated Lists, Explore by Decade, Browse Genres, More to Explore
(all the older rows). Each section is a folder in `sections/` with its own component and hook,
wrapped in its own error boundary and staggered spring entrance. Settings > Discover has one switch
per section (kv `home:sections:v1`, backed up by Sync). `sections/engine.ts` is the seam for the
Pass 2 recommendation engine: Pick of the Day and Made for You only read films through it.
Pick of the Day is saved per calendar day (`home:pick-of-day:v1`). Curated Lists come from
`sections/curated-lists/vibes.ts`; a list's id (`curated:<vibe>:<count>:<seed>`) rebuilds it on
its page. Decade and genre tiles open See All doors (`door:decade-1970`, `door:genre-27`).
New sections must use TMDB only (no OMDb).

Owns the **Home** tab, Apple TV style:

- **For You Tonight**: one big daily pick (rotates among your top 3) on a short banner, a quarter of
  the screen like Profile, with the title logo, the reason ("Because you loved Arrival"), details,
  logline, and Watchlist / Party buttons. Tap the art or title for the film page.
- **Mood chips** (`moods.ts`): Cosy, Mind-bending, Laugh, Edge of Seat, Tearjerker, Date Night. Each is a
  genre rule; one tap filters every row and the pick. Tap again to clear.
- **Rows**: Top Picks for You, Because you watched … (first), Your Watchlist, Hidden Gems for You,
  your favourite director, Trending This Week, New Releases, more Because you watched, Recently Watched.
  Recommendation rows have **See All** (route `src/app/home/[row].tsx`).
- **One-tap Party**: every row header has a small Party button that starts pass-the-phone with that
  row's films (`party-launch.ts`, through the Party module's entry point).
- **Friends' Activity**: a coming-soon card at the bottom.
- `MoreLikeThis`, a related-films row shown at the bottom of each film page.

## Fresh every open

- Each open and each pull to refresh uses a new random seed. Rows draw from a big pool (two pages of
  TMDB lists, 15 seed films) in weighted random order: weight = e^(-rank/12), so the best matches
  usually lead but the mix changes. Films shown in the last 3 days weigh a quarter (`memory.ts`).
- 1 in 8 films in taste rows (Top Picks, Because you watched) comes from outside your top 3 genres,
  captioned "Something different".
- For You Tonight is saved per evening (5 am to 5 am) and only changes with a mood, Not for Me, or watching it.
- Hold a poster (`poster-menu.tsx`): Add to Watchlist, Mark as Watched, Rate, Add to Party Deck, Not for Me
  (hidden forever, `home:hidden:v1`). The Party Deck shows as a row with a Party button.

## Smart rows

- Hidden Gems: your top picks that few people have rated (under 3,000 votes, 7+), then TMDB discover
  in your 3 favourite genres (7.2+, 150 to 2,500 votes).
- Favourite director: the director whose films you rated highest (sum of taste weights), their films
  you haven't logged, most popular first.
- New Releases: released in the last 90 days, most popular first.

## How recommendations work (`recommend.ts`)

1. Each watched film gets a taste weight from your rating: 5★ = 2.25, 4★ = 1.25, 3★ = 0.25,
   2★ = -0.75 (pushes away), unrated = 0.5. Favorites add 1; watched in the last 30 days ×1.3.
2. Your 10 strongest films (plus up to 3 clear dislikes) are the seeds. For each seed we fetch TMDB
   "recommendations" (people who liked it also liked), topped up with "similar".
3. A candidate's score = sum over seeds of seed weight × position score (1st in list = 1, 5th ≈ 0.5).
   Films suggested by several films you loved rise to the top. A tiny bonus for well-rated films
   breaks ties.
4. Anything you have logged is removed from the rows.

## Inspiration pool

`catalog.ts` holds the row pool: Because You Loved (one per favourite), 16 theme worlds, decades,
countries, and the core rows. Each open draws 8–10 by weight with per-group limits
(`GROUP_LIMIT`); drawn rows load lazily with a skeleton. Also on Discover: the weekly Spotlight
(`spotlight.tsx`), Explore doors (`doors.tsx`, See All id `door:<id>`) and Surprise Me
(`surprise.tsx`, a top-rated film outside your usual genres).

## Data

- TMDB calls live in `tmdb.ts`. Saved on the device under keys starting `home:` (id lookups forever,
  related lists 3 days, trending 1 day), so Home opens instantly after the first load.
  Discover/keyword/credits calls go through the shared `cachedJson` (stale-while-revalidate).
- Reads the shared log (`@/lib/store`) and OMDb (`getFilm` in `@/lib/api`); the only write is the
  banner's + Watchlist button, through the shared `update`.

Change files here freely. Do not edit other pages from this module.
