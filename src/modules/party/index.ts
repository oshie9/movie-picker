/**
 * Party module: the Party tab (account, friends, start/join), a friend's films, and the party room.
 * Everything for those pages lives in this folder. Other pages should import only from here.
 * Every page is wrapped in an error safety net (error-boundary.tsx).
 */
import { guarded } from './error-boundary';
import { FriendScreen as Friend } from './friend-screen';
import { LocalPartyScreen as Local } from './local/local-party-screen';
import { PartyRoomScreen as Room } from './room-screen';
import { PartyScreen as Landing } from './screen';

export const FriendScreen = guarded(Friend);
export const LocalPartyScreen = guarded(Local);
export const PartyRoomScreen = guarded(Room);
export const PartyScreen = guarded(Landing);
export { startPartyWithFilms } from './local/preset';
export type { DeckFilm } from './swipe-deck';
export { PartySettingsSection } from './settings-section';
