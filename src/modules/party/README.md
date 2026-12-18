# Party module

Owns the **Party** tab and the pages it opens:

- `screen.tsx`: Party tab landing: spotlight, "Party" (SF Pro), poster carousel on a ring of light
  (`landing/carousel.tsx`, spin it or tap the centre poster), Host Party (sheet: One iPhone or Everyone's Phones),
  Join Party (4-letter code), How it works, then friends once the online account is ready.
- `friend-screen.tsx`: a friend's watched films, watchlist and favourites (`/friend/[id]`).
- `local/`: **Pass the phone** (`/pass-the-phone`), works with no account. Each piece is its own file
  and can be removed on its own (swap in a plain view where it was used):
  - `local-party-screen.tsx`: the flow (setup, hand-off, swiping, results, reveal). The screen is locked
    while a party runs: no edge-swipe back, and the ✕ asks before ending.
  - `session.ts`: saves the party after every swipe (`party:local-session`, 12 h) and offers
    "Continue Your Party?" next time the screen opens.
  - `setup-flow.tsx`: one question per screen (names, film count 10–50, genres, time budget, options): large SF Pro
    title over a glass icon, glass option tiles (selected = warm white), spring progress dots, warm-white Continue pill.
    Settings remembered under `party:local-settings`.
  - `deck.ts`: up to 40% watchlist, up to 40% TMDB recommendations for top-rated films, the rest
    well-rated films in the chosen genres, plus an optional wildcard. Each player gets their own shuffle.
  - `match-pill.tsx`: a quiet "It's a match" capsule with a soft haptic when a later player agrees.
  - `final-three.tsx`: every film everyone said yes to (or the closest three) as Apple Wallet passes;
    the chosen pass's artwork, blurred, tints the page. "Choose for Us" spins through and lands.
  - `hold-button.tsx`: press and hold to lock in; a ring fills with faster, firmer haptic ticks.
  - `reveal.tsx`: the winner page: light falls, a ring of light sweeps in, a pedestal rises and the
    poster settles onto it with a thud; laurels "The Winner", party consensus with avatars, and
    Where to Watch (TMDB watch page), My List (adds to the watchlist) and ⓘ.
- `swipe-deck.tsx`: the shared swipe stack used by both party kinds. Gestures and motion run on the
  UI thread (Gesture Handler v3 + Reanimated), and which card is on top is tracked there too, so the
  next card is promoted in the same frame the last one leaves. Active card with a warm rim (green or
  red as it heads off), two cards fanned behind it, glass ✕ and glowing heart buttons, three mood tags on
  each card, tap a card for the details sheet, double-tap to love.
- `details-sheet.tsx`: the details sheet (swipe deck and final pick): year, content rating, runtime, genres,
  IMDb / Rotten Tomatoes / Metacritic, moods, plot, trailer, director and stars, Where to Watch (TMDB
  providers for the phone's region), Seen It (you and friends, from the shared logs), cast row.
- `landing/carousel.tsx`: centre poster sharp; the others blur and dim by distance (two pre-blurred
  copies cross-faded on the UI thread) and melt into the room at the sides.
- `room-screen.tsx`: the online party (`/room/[id]`): lobby, swiping, match, shortlist. Edge-swipe back is off while swiping.

Built on the shared design system (`@/design`): colours, type (SF Pro), springs, haptics, Button,
IconButton and AmbientGlow come from there, so Party feels like every other page.

Route files in `src/app/` only re-export these screens.
Uses the shared account (`@/lib/account`), party data (`@/lib/party`) and Supabase client (`@/lib/supabase`).
Each scrolling page uses the shared `StretchyHeader` so pulling down grows the artwork instead of showing a hard edge.

Change files here freely. Do not edit other pages from this module.

## Solo ("Just me")
`local/solo/`: Who's watching? has Just Me / With Others. Solo uses the same setup, swipes the deck with
no hand-off, then `bracket.ts` seeds the keepers (loved first, then deck order = taste rank, max 16,
odd round = top seed bye) and `head-to-head.tsx` plays it: tap or swipe toward a poster, round title
cards, the Final as two Wallet passes with Lock It In, then the Spotlight. Saved in the session
(`game.bracket`, phase `bracket`) and locked like a party. 0 kept = `solo-empty.tsx`, 1 kept = Spotlight.
Switch: Settings › Party › Head-to-Head Finals (`soloBracket`; off = the usual ranked results).

## Pick rework (tab renamed "Pick")
- Landing: "Start Picking" lit glass pill under the shelf opens `/pass-the-phone` setup.
- `includeWatchlist` setting (setup last step + Settings > Party): off leaves watchlist films out of the deck entirely.
- Solo final: the last two as full posters side by side (lean/tap to choose, warm rim), `LockPill` "Lock It" (tap, light tick on press, heavy + success on release). Group results use `LockPill` too; `HoldPill` stays exported, unused.
- Spotlight: poster + facts centred with an overhead beam; meta (year · runtime · rating · IMDb), 2-line logline, "View Film ›", compact Where to Watch / Add to List row, Log It Later moved to a top-right clock.
