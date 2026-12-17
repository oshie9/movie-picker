import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { DISCOVER_SECTIONS, isRowOn, isSectionOn, MORE_TO_EXPLORE_ROWS } from './registry';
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
      {MORE_TO_EXPLORE_ROWS.map((r) => (
        <ListRow key={r.id} title={`More to Explore: ${r.title}`}
          trailing={<Switch value={isRowOn(r.id, switches)} onValueChange={(v) => { haptics.select(); setSectionEnabled(r.id, v); }}
            trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel={r.title} />} />
      ))}
    </ListGroup>
  );
}
