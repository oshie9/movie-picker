import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { setProfile, type ProfileData } from './store';

/** Lets you choose and crop a square photo, then keeps a copy in the app's documents folder. */
export async function choosePhoto(current: ProfileData['photo']) {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8,
  });
  if (result.canceled || !result.assets[0]) return;
  const copy = new File(Paths.document, `profile-photo-${Date.now()}.jpg`);
  new File(result.assets[0].uri).copy(copy);
  setProfile({ photo: copy.uri });
  if (current) {
    try { new File(current).delete(); } catch { /* already gone */ }
  }
}
