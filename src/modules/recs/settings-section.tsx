import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { setRecsSetting, useRecsSettings, type RecsSettings } from './settings';

const ROWS: { key: keyof RecsSettings; title: string }[] = [
  { key: 'pickOfTheDay', title: 'Pick of the Day' },
  { key: 'madeForYou', title: 'Made for You' },
  { key: 'moreLikeThis', title: 'More Like This' },
  { key: 'party', title: 'Party Picks' },
];

/** Settings > Smarter Recommendations: where the new engine is used. Off goes back to the older picks. */
export function RecsSettingsSection() {
  const s = useRecsSettings();
  return (
    <ListGroup header="Smarter Recommendations"
      footer="Matches director, cast, themes, era and tone, with a reason for every pick. Turn one off to go back to the simpler picks there.">
      {ROWS.map((r) => (
        <ListRow key={r.key} title={r.title}
          trailing={<Switch value={s[r.key]} onValueChange={(v) => { haptics.select(); setRecsSetting(r.key, v); }}
            trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel={`Smarter ${r.title}`} />} />
      ))}
    </ListGroup>
  );
}
