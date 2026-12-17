/** Turns a fetch failure into words a person understands, with a calm offline message. */
export function friendlyError(e: unknown, fallback = 'Something went wrong. Try again.') {
  const msg = e instanceof Error ? e.message : '';
  if (/network|failed to fetch|timed? ?out|offline/i.test(msg) || e instanceof TypeError) {
    return "You're offline. Check your connection and try again.";
  }
  return msg || fallback;
}
