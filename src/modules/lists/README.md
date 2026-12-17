# Lists module

Your own named collections of films, watched or not. Owned by the "Build Lists in Movies" thread.

- **Data**: `store.ts`, kv `lists:v1` (+ `lists:settings:v1` for the Settings switch). Both are in Sync's `BACKED_UP_KEYS`.
- **Movies > Lists tab**: `ListsCollection` (stacked-poster covers, New List tile). Movies' Grid renders it when the Lists pill is on.
- **List page**: `/list/[id]` → `ListScreen`. Hold a row to drag it (UI-thread gestures, edge auto-scroll), ⋯ for Edit / Remove Films / Rank / Delete, Start a Party via Party's `startPartyWithFilms`.
- **Add to List**: `openAddToList(films)` from anywhere; `AddToListHost` is mounted once in the root layout. Used by Discover's poster hold menu and Movies' hold-to-select bar.
- **Add Films** sheet searches with `searchFilms` (Search module) and backfills art/genres with `getFilm`.
