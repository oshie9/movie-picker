# film-where-to-watch

Where to Watch tile on the film page (beside Watched / Watchlist / heart) and the app-wide sheet.

- Data: TMDB `/movie/{id}/watch/providers` through film-core's cached `tmdb()` (one request per film, all regions). Data by JustWatch: keep the credit line.
- Sheet groups: Stream (subscription, free, free with ads), Rent, Buy. TMDB gives no prices, so none are shown. Rows open TMDB's watch link for the region in the in-app browser.
- Region: phone locale, overridable in the sheet; kv `film-where-to-watch:region:v1` (phone only, not backed up).
- `openWhereToWatch({ imdbID?, tmdbId?, title })` opens the sheet anywhere; returns false when switched off (Settings > Film Page > Where to Watch). Used by Discover's Watch Tonight and the Party winner.
