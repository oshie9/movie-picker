import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { setFilmPageSetting, useFilmPageSettings, type FilmPageSettings } from './settings';

const ROWS: { key: keyof FilmPageSettings; label: string; hint?: string }[] = [
  { key: 'trailer', label: 'Trailer Button' },
  { key: 'whereToWatch', label: 'Where to Watch', hint: 'Streaming, rent and buy options for your region' },
  { key: 'castCrew', label: 'Cast & Crew' },
  { key: 'stills', label: 'Stills Gallery' },
  { key: 'slideToRate', label: 'Slide to Rate', hint: 'Drag across the stars. Tapping always works.' },
  { key: 'slideHaptics', label: 'Haptic Ticks While Sliding' },
  { key: 'ratingDetails', label: 'Rate the Details', hint: 'Story, Acting, Cinematography and Sound sliders' },
  { key: 'ratingEffects', label: 'Rating Animations', hint: 'Release pulse and the 5 star shimmer' },
];

/** The Film Page block of the Settings page. */
export function FilmPageSettingsSection() {
  const s = useFilmPageSettings();
  return (
    <ListGroup header="Film Page">
      {ROWS.map((r) => (
        <ListRow key={r.key} title={r.label} subtitle={r.hint}
          trailing={
            <Switch value={s[r.key]} accessibilityLabel={r.label}
              disabled={r.key === 'slideHaptics' && !s.slideToRate}
              trackColor={{ true: colors.accent, false: colors.fill }}
              onValueChange={(v) => { haptics.select(); setFilmPageSetting(r.key, v); }} />
          } />
      ))}
    </ListGroup>
  );
}
