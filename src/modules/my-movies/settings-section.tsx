import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow, setBadgesEnabled, useBadgesEnabled } from '@/design';

import { setMyMoviesSetting, useMyMoviesSettings, type MyMoviesSettings } from './settings';

type BoolKey = { [K in keyof MyMoviesSettings]: MyMoviesSettings[K] extends boolean ? K : never }[keyof MyMoviesSettings];
type Row = { key: BoolKey; label: string; hint?: string };

const DETAIL_ROWS: Row[] = [
  { key: 'showTitle', label: 'Title' },
  { key: 'showYear', label: 'Year' },
  { key: 'showAverageRating', label: 'Average Rating', hint: 'IMDb score out of 10' },
  { key: 'showYourRating', label: 'Your Rating' },
  { key: 'showFade', label: 'Fade Behind Text', hint: 'Keeps text readable on bright posters' },
];

/** The My Movies block of the Settings page, in the shared inset-grouped list style. */
export function MyMoviesSettingsSection() {
  const s = useMyMoviesSettings();
  const badges = useBadgesEnabled();

  return (
    <>
      <ListGroup header="Movies" footer="Turn film info off for a clean wall of posters.">
        <ListRow
          title="Show Film Info on Posters"
          subtitle={s.showInfo ? undefined : 'Clean feed: posters only'}
          trailing={<Toggle k="showInfo" value={s.showInfo} label="Show film info on posters" />}
        />
        <ListRow
          title="Show Watched Badges"
          subtitle="A check for watched films and a bookmark for your watchlist, on posters everywhere"
          trailing={<Switch value={badges} onValueChange={(v) => { haptics.select(); setBadgesEnabled(v); }} trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel="Show watched badges" />}
        />
      </ListGroup>
      <ListGroup header="On Each Poster">
        {DETAIL_ROWS.map((r) => (
          <ListRow
            key={r.key}
            title={r.label}
            subtitle={r.hint}
            trailing={<Toggle k={r.key} value={s[r.key]} disabled={!s.showInfo} label={r.label} />}
          />
        ))}
      </ListGroup>
    </>
  );
}

function Toggle({ k, value, disabled, label }: { k: BoolKey; value: boolean; disabled?: boolean; label: string }) {
  return (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={(v) => {
        haptics.select();
        setMyMoviesSetting(k, v);
      }}
      trackColor={{ true: colors.accent, false: colors.fill }}
      accessibilityLabel={label}
    />
  );
}
