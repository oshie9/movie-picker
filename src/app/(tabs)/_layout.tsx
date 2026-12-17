import { NativeTabs } from 'expo-router/native-tabs';

import { colors } from '@/constants/theme';

/**
 * Every tab sets disableAutomaticContentInsets. Without it, iOS native tabs force the first
 * ScrollView of each page to inset its content below the status bar, which leaves a black strip
 * under the Dynamic Island and stops banner images from reaching the top edge.
 * Each page pads its own top and bottom instead (bottom: safe-area bottom + room for the tab bar).
 */
export default function TabsLayout() {
  return (
    <NativeTabs tintColor={colors.accent} backgroundColor={colors.background}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Discover</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="library" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Movies</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'film.stack', selected: 'film.stack.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="party" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Party</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.3', selected: 'person.3.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} />
      </NativeTabs.Trigger>
      {/* iOS 26 shows the search tab on its own, at the bottom right, like Apple TV and Music. */}
      <NativeTabs.Trigger name="search" role="search">
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
