import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { setFindTonightSetting, useFindTonightSettings, type FindTonightSettings } from './settings';

const ROWS: { key: keyof FindTonightSettings; title: string }[] = [
  { key: 'enabled', title: 'Discovery Queue' },
  { key: 'rouletteButton', title: 'Watchlist Roulette Button' },
];

/** Settings > Discovery Queue. Off hides the Discover card and the Watchlist button; nothing is deleted. */
export function FindTonightSettingsSection() {
  const s = useFindTonightSettings();
  return (
    <ListGroup header="Discovery Queue" footer="Pick a mood and swipe: right for your Watchlist, left to pass, up if you’ve seen it. The roulette button sits on your Watchlist.">
      {ROWS.map((r) => (
        <ListRow key={r.key} title={r.title}
          trailing={<Switch value={s[r.key]} disabled={r.key !== 'enabled' && !s.enabled}
            onValueChange={(v) => { haptics.select(); setFindTonightSetting(r.key, v); }}
            trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel={r.title} />} />
      ))}
    </ListGroup>
  );
}
