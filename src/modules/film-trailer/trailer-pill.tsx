import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { colors, GlassSurface, PressableScale, type } from '@/design';
import { useFilmExtras, useFilmPageSettings, type Trailer } from '@/modules/film-core';

import { TrailerPlayer } from './trailer-player';

/**
 * Small frosted "▶ Trailer" pill for the film banner. Renders nothing when the film has no
 * trailer, or when Trailer Button is off in Settings.
 */
export function TrailerPill({ imdbID }: { imdbID: string }) {
  const { trailer: enabled } = useFilmPageSettings();
  const extras = useFilmExtras(imdbID);
  const [playing, setPlaying] = useState<Trailer | null>(null);
  const trailer = extras?.trailer;
  if (!enabled || !trailer) return null;
  return (
    <>
      <PressableScale haptic="tap" onPress={() => setPlaying(trailer)} hitSlop={8}
        accessibilityRole="button" accessibilityLabel="Play trailer" style={styles.pill}>
        <GlassSurface style={[StyleSheet.absoluteFill, styles.round]} />
        <SymbolView name="play.fill" size={12} tintColor={colors.text} weight="semibold" />
        <Text style={styles.label}>Trailer</Text>
      </PressableScale>
      <TrailerPlayer trailer={playing} onClose={() => setPlaying(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 14, borderRadius: 16 },
  round: { borderRadius: 16 },
  label: { ...type.footnote, fontWeight: '600', color: colors.text },
});
