/**
 * Settings module: the one Settings page, opened from the gear on Profile (route /profile/settings).
 * Each module adds its own section to screen.tsx; nothing else lives here.
 */
import { guarded } from '@/modules/profile';

import { SettingsScreen as Settings } from './screen';

export const SettingsScreen = guarded(Settings, 'Settings');
