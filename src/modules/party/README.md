# Party module

Owns the **Party** tab and the pages it opens:

- `screen.tsx`: Party tab. Name sign-up, friend code, add friends, start or join a party.
- `friend-screen.tsx`: a friend's watched films, watchlist and favourites (`/friend/[id]`).
- `local/`: **Pass the phone** (`/pass-the-phone`), works with no account. Each piece is its own file
  and can be removed on its own (swap in a plain view where it was used):
  - `local-party-screen.tsx`: the flow (setup, hand-off, swiping, results, reveal). The screen is locked
    while a party runs: no edge-swipe back, and the ✕ asks before ending.
  - `session.ts`: saves the party after every swipe (`party:local-session`, 12 h) and offers
    "Continue Your Party?" next time the screen opens.
  - `setup-flow.tsx`: one question per screen (names, film count 10–50, genres, time budget, options).
    Settings remembered under `party:local-settings`.
  - `deck.ts`: up to 40% watchlist, up to 40% TMDB recommendations for top-rated films, the rest
    well-rated films in the chosen genres, plus an optional wildcard. Each player gets their own shuffle.
  - `match-pill.tsx`: a quiet "It's a match" capsule with a soft haptic when a later player agrees.
  - `final-three.tsx`: every film everyone said yes to (or the closest three) as Apple Wallet passes;
    the chosen pass's artwork, blurred, tints the page. "Choose for Us" spins through and lands.
  - `hold-button.tsx`: press and hold to lock in; a ring fills with faster, firmer haptic ticks.
  - `reveal.tsx`: the winner on a pedestal, like an Apple TV Top Chart No. 1: spotlight, a giant "1",
    the poster rises onto a lit stage with a reflection and lands with a thud, a gloss sweeps across,
    then laurels "No. 1 Tonight", the title logo and how everyone voted.
- `swipe-deck.tsx`: the shared swipe card stack used by both party kinds. Apple TV layout: a clean
  2:3 poster with only the title and one line of details under it; the info button opens the plot and
  details in a sheet. Each card owns its own position value and the top two posters render as one keyed
  list, so a picked card never flashes back and the next poster never reloads.
- `room-screen.tsx`: the online party (`/room/[id]`): lobby, swiping, match, shortlist. Edge-swipe back is off while swiping.

Route files in `src/app/` only re-export these screens.
Uses the shared account (`@/lib/account`), party data (`@/lib/party`) and Supabase client (`@/lib/supabase`).
Each scrolling page uses the shared `StretchyHeader` so pulling down grows the artwork instead of showing a hard edge.

Change files here freely. Do not edit other pages from this module.
