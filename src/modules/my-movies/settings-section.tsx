import { StyleSheet, Switch, Text, View } from 'react-native';

import { colors, radius } from '@/constants/theme';

import { setMyMoviesSetting, useMyMoviesSettings, type MyMoviesSettings } from './settings';

type BoolKey = { [K in keyof MyMoviesSettings]: MyMoviesSettings[K] extends boolean ? K : never }[keyof MyMoviesSettings];
type Row = { key: BoolKey; label: string; hint?: string };

const DETAIL_ROWS: Row[] = [
  { key: 'showTitle', label: 'Title' },
  { key: 'showYear', label: 'Year' },
  { key: 'showAverageRating', label: 'Average rating', hint: 'IMDb score out of 10' },
  { key: 'showYourRating', label: 'Your rating' },
  { key: 'showFade', label: 'Fade behind text', hint: 'Keeps text readable on bright posters' },
];

/** The My Movies block of the Settings page. */
export function MyMoviesSettingsSection() {
  const s = useMyMoviesSettings();

  return (
    <View style={styles.section}>
      <Text style={styles.heading}>My Movies</Text>
      <View style={styles.card}>
        <ToggleRow
          label="Show film info on posters"
          hint={s.showInfo ? undefined : 'Clean feed: posters only'}
          value={s.showInfo}
          onChange={(v) => setMyMoviesSetting('showInfo', v)}
        />
        {DETAIL_ROWS.map((r) => (
          <ToggleRow
            key={r.key}
            label={r.label}
            hint={r.hint}
            value={s[r.key]}
            disabled={!s.showInfo}
            indent
            onChange={(v) => setMyMoviesSetting(r.key, v)}
          />
        ))}
      </View>
      <Text style={styles.footer}>Turn film info off for a clean wall of posters.</Text>
    </View>
  );
}

type ToggleProps = {
  label: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  indent?: boolean;
  onChange: (v: boolean) => void;
};

function ToggleRow({ label, hint, value, disabled, indent, onChange }: ToggleProps) {
  return (
    <View style={[styles.row, indent && styles.indent, disabled && styles.disabled]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.accent, false: colors.surfaceRaised }}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  heading: { color: colors.textSecondary, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4, marginLeft: 16 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 10, paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
  indent: { paddingLeft: 28 },
  disabled: { opacity: 0.4 },
  label: { color: colors.text, fontSize: 16 },
  hint: { color: colors.textSecondary, fontSize: 12.5, marginTop: 2 },
  footer: { color: colors.textTertiary, fontSize: 13, marginHorizontal: 16 },
});
