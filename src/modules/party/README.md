# Party module

Owns the **Party** tab and the pages it opens:

- `screen.tsx`: Party tab. Name sign-up, friend code, add friends, start or join a party.
- `friend-screen.tsx`: a friend's watched films, watchlist and favourites (`/friend/[id]`).
- `room-screen.tsx` + `swipe-deck.tsx`: the party itself (`/room/[id]`): lobby, swiping, match, shortlist.

Route files in `src/app/` only re-export these screens.
Uses the shared account (`@/lib/account`), party data (`@/lib/party`) and Supabase client (`@/lib/supabase`).
Each scrolling page uses the shared `StretchyHeader` so pulling down grows the artwork instead of showing a hard edge.

Change files here freely. Do not edit other pages from this module.
