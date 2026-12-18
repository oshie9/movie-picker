import { useState } from 'react';
import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { loadSettings, saveSettings, type LocalSettings } from './local/settings';

type BoolKey = 'includeWatchlist' | 'wildcard' | 'includeRewatches' | 'loveSwipe' | 'shuffleEach' | 'soloBracket';

const ROWS: { key: BoolKey; title: string; subtitle: string }[] = [
  { key: 'includeWatchlist', title: 'Include My Watchlist', subtitle: 'Films you saved to watch can appear' },
  { key: 'wildcard', title: 'Add a Wildcard', subtitle: 'One hidden gem you might not pick yourselves' },
  { key: 'includeRewatches', title: 'Include Rewatches', subtitle: 'Films you\u2019ve already seen can appear' },
  { key: 'loveSwipe', title: 'Double-Tap to Love', subtitle: 'Loved films rank higher' },
  { key: 'shuffleEach', title: 'Shuffle for Each Person', subtitle: 'Everyone sees the films in a different order' },
  { key: 'soloBracket', title: 'Head-to-Head Finals', subtitle: 'Just you: your keepers face off until one is left' },
];

/** The Party block of the Settings page: the same pass-the-phone defaults as the last setup step (key `party:local-settings`). */
export function PartySettingsSection() {
  const [s, setS] = useState<LocalSettings>(loadSettings);
  const set = (key: BoolKey, value: boolean) => {
    haptics.select();
    // Re-read so names, genres and deck size picked in setup are never overwritten.
    const next = { ...loadSettings(), [key]: value };
    saveSettings(next);
    setS(next);
  };

  return (
    <ListGroup header="Party" footer="Defaults for your next party. You can still change them in setup.">
      {ROWS.map((r) => (
        <ListRow
          key={r.key}
          title={r.title}
          subtitle={r.subtitle}
          trailing={<Switch value={s[r.key]} onValueChange={(v) => set(r.key, v)} trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel={r.title} />}
        />
      ))}
    </ListGroup>
  );
}
