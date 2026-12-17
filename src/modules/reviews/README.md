# Reviews

Written reviews on logged films.

- Data: `LogEntry.review = { text, spoiler, updatedAt } | null`, saved with `useLog().setReview(imdbID, review)`.
  `update` and `addViewing` keep an existing review.
- `ReviewSection`: in the film page's rating card. Shows "Write a Review" once the film is rated, or your review with Edit.
- `ReviewEditorScreen`: full-screen modal at `/review/[id]`. Spoiler switch, Save, Delete, discard prompt.
- `ReviewSnippet` / `SpoilerText`: a quote for lists. Spoilers show blurred with "Tap to Reveal".
- Later: friends' reviews (with Friends' Activity).
