import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { setListsEnabled, useListsEnabled } from './store';

/** The Lists block of Settings: one switch for the whole feature. Your lists are kept when it's off. */
export function ListsSettingsSection() {
  const on = useListsEnabled();
  return (
    <ListGroup header="Lists" footer="Your own collections in Movies. Turning this off hides them; nothing is deleted.">
      <ListRow
        title="Show Lists"
        trailing={<Switch value={on} onValueChange={(v) => { haptics.select(); setListsEnabled(v); }} trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel="Show Lists" />}
      />
    </ListGroup>
  );
}
