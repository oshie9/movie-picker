import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { DISCOVER_SECTIONS, isSectionOn } from './registry';
import { setSectionEnabled, useSectionSwitches } from './store';

/** Settings > Discover: one switch per Discover section. Nothing is deleted when one is off. */
export function DiscoverSettingsSection() {
  const switches = useSectionSwitches();
  return (
    <ListGroup header="Discover" footer="Choose what shows on Discover. Turning a section off only hides it.">
      {DISCOVER_SECTIONS.map((s) => (
        <ListRow key={s.id} title={s.title}
          trailing={<Switch value={isSectionOn(s, switches)} onValueChange={(v) => { haptics.select(); setSectionEnabled(s.id, v); }}
            trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel={s.title} />} />
      ))}
    </ListGroup>
  );
}
