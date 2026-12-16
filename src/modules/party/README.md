# Party module

Owns the **Party** tab and the pages it opens:

- `screen.tsx`: Party tab. Name sign-up, friend code, add friends, start or join a party.
- `friend-screen.tsx`: a friend's watched films, watchlist and favourites (`/friend/[id]`).
- `local/`: **Pass the phone** (`/pass-the-phone`), works with no account. `setup-flow.tsx` asks one
  question per screen like iPhone setup: who's watching, how many films (10–50), genres, how much time
  you have (time budget), then options (wildcard, rewatches, double-tap to love, show plot, shuffle per
  person); remembered under `party:local-settings`. Results let you pick one film and Lock It In, which
  plays a cinematic reveal with no way back to the list. A hand-off
  screen between players, swiping (right yes, left no, up love it, undo), and results: films everyone
  said yes to, loved ones first; otherwise the closest films, plus "Decide for us".
  The deck (`local/deck.ts`): up to 40% your watchlist, up to 40% TMDB recommendations for your
  top-rated films, the rest well-rated films in the chosen genres. Each player gets their own shuffle.
- `swipe-deck.tsx`: the shared swipe card stack used by both party kinds. Apple TV layout: a clean
  2:3 poster, with reason, title, details and an optional two-line plot under it; the info button opens
  the full details in a sheet. Each card owns its own position value and the top two posters render as
  one keyed list, so a picked card never flashes back and the next poster never reloads.
- `room-screen.tsx`: the online party (`/room/[id]`): lobby, swiping, match, shortlist.

Route files in `src/app/` only re-export these screens.
Uses the shared account (`@/lib/account`), party data (`@/lib/party`) and Supabase client (`@/lib/supabase`).
Each scrolling page uses the shared `StretchyHeader` so pulling down grows the artwork instead of showing a hard edge.

Change files here freely. Do not edit other pages from this module.
