/**
 * Profile module: the Profile tab (banner, photo, name, stat row, Top 5) and its sheets
 * (Edit Profile, Top 5 editor, banner and film picker). Everything for that page lives here.
 */
import { EditProfileScreen as Edit } from './edit-screen';
import { guarded } from './error-boundary';
import { FavouritesScreen as Favourites } from './favourites-screen';
import { PickScreen as Pick } from './pick-screen';
import { ProfileScreen as Profile } from './screen';

export { guarded };
// Every Profile page sits behind a safety net, so an error shows a message instead of a blank page.
export const ProfileScreen = guarded(Profile, 'Profile');
export const EditProfileScreen = guarded(Edit, 'Edit Profile');
export const FavouritesScreen = guarded(Favourites, 'Favorites');
export const PickScreen = guarded(Pick, 'This page');
export { profileStats } from './stats';
export { useProfile } from './store';
