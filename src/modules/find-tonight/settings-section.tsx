import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { setFindTonightSetting, useFindTonightSettings, type FindTonightSettings } from './settings';

const ROWS: { key: keyof FindTonightSettings; title: string }[] = [
  { key: 'enabled', title: 'Find Tonight' },
  { key: 'rouletteButton', title: 'Watchlist Roulette Button' },
];

/** Settings > Find Tonight. Off hides the Discover card and the Watchlist button; nothing is deleted. */
export function FindTonightSettingsSection() {
  const s = useFindTonightSettings();
  return (
    <ListGroup header="Find Tonight" footer="Can’t decide? Pick a mood and a time, get three films. The roulette button sits on your Watchlist.">
      {ROWS.map((r) => (
        <ListRow key={r.key} title={r.title}
          trailing={<Switch value={s[r.key]} disabled={r.key !== 'enabled' && !s.enabled}
            onValueChange={(v) => { haptics.select(); setFindTonightSetting(r.key, v); }}
            trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel={r.title} />} />
      ))}
    </ListGroup>
  );
}
