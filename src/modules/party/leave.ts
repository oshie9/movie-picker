import { router } from 'expo-router';

/**
 * Leaves a Party page: back to wherever it was opened from (the Party tab, or a Discover row),
 * or straight to the Party tab when there's nothing to go back to, so you can never be stranded.
 */
export function leavePartyPage() {
  if (router.canGoBack()) router.back();
  else router.replace('/party');
}
