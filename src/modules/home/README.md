# Home module

Owns the **Home** tab, Apple TV style:

- A full-bleed banner with one recommended film (changes daily among your top 3 picks), its IMDb
  logline, and Details / + Watchlist pills.
- Rows: **Top Picks for You**, **Because you watched …** (up to 3), Your Watchlist, Recently Watched,
  Popular This Week. Recommendation rows have **See All** (route `src/app/home/[row].tsx`).
- `MoreLikeThis`, a related-films row shown at the bottom of each film page.

## How recommendations work (`recommend.ts`)

1. Each watched film gets a taste weight from your rating: 5★ = 2.25, 4★ = 1.25, 3★ = 0.25,
   2★ = -0.75 (pushes away), unrated = 0.5. Favorites add 1; watched in the last 30 days ×1.3.
2. Your 10 strongest films (plus up to 3 clear dislikes) are the seeds. For each seed we fetch TMDB
   "recommendations" (people who liked it also liked), topped up with "similar".
3. A candidate's score = sum over seeds of seed weight × position score (1st in list = 1, 5th ≈ 0.5).
   Films suggested by several films you loved rise to the top. A tiny bonus for well-rated films
   breaks ties.
4. Anything you have logged is removed from the rows.

## Data

- TMDB calls live in `tmdb.ts`. Saved on the device under keys starting `home:` (id lookups forever,
  related lists 3 days, trending 1 day), so Home opens instantly after the first load.
- Reads the shared log (`@/lib/store`) and OMDb (`getFilm` in `@/lib/api`); the only write is the
  banner's + Watchlist button, through the shared `update`.

Change files here freely. Do not edit other pages from this module.
