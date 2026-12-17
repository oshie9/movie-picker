# Search module

Owns finding films by title. `searchFilms(query)` returns `SearchResult[]` with IMDb ids, so
results open the existing film page and log as before.

- Searches TMDB, which matches half-typed words and ranks by popularity.
- If nothing matches well, it also tries looser pieces of the query (no spaces, one word left
  out, the start of each long word) and re-ranks everything by typo distance (`match.ts`).
- Handles a wrong, missing, extra or swapped letter, missing or extra spaces, punctuation,
  accents, "&" vs "and", and a leading "The".
- Falls back to the old OMDb exact search if the TMDB key is missing.
- Used by My Movies' search (`src/modules/my-movies/search-results.tsx`).

Change files here freely. Do not edit other pages from this module.

## People search
`searchPeople(query)` (people.ts) finds actors, directors and crew via TMDB search/person, cached with
the shared `cachedJson` (failures never cached). The Search tab runs it beside `searchFilms` and shows
Top Results / Films / People; tapping a person opens `/person/[id]`.
