import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenTitle } from '@/components/screen-title';
import { StretchyHeader, useStretchyScroll } from '@/components/stretchy-header';
import { colors, radius, space } from '@/constants/theme';
import { useLog } from '@/lib/store';

const HEADER_HEIGHT = 230;
// The tab bar floats over the page, so leave room under the last card.
const TAB_BAR_SPACE = 80;
const GENRE_COLORS = [colors.accent, '#7FB3E8', '#9FD3A8', '#8E8E96'];

export function StatsScreen() {
  const insets = useSafeAreaInsets();
  const { entries } = useLog();
  const watched = entries.filter((e) => e.status === 'watched');
  const rated = watched.filter((e) => e.rating != null);
  const avg = rated.length ? rated.reduce((s, e) => s + (e.rating ?? 0), 0) / rated.length : null;
  const minutes = watched.reduce((s, e) => s + (e.runtimeMinutes ?? 0), 0);
  const year = new Date().getFullYear().toString();
  const thisYear = watched.filter((e) => e.watchedAt?.startsWith(year)).length;

  const genreCounts = new Map<string, number>();
  watched.forEach((e) => e.genres.forEach((g) => genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1)));
  const genres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const genreMax = genres[0]?.[1] ?? 1;

  const spread = Array.from({ length: 10 }, (_, i) => rated.filter((e) => e.rating === (i + 1) / 2).length);
  const spreadMax = Math.max(1, ...spread);

  const { scrollY, scrollProps } = useStretchyScroll();
  // Backdrop: your highest-rated film (favourites win ties).
  const art = [...watched]
    .filter((e) => e.backdrop)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(b.favorite) - Number(a.favorite))[0]?.backdrop ?? null;

  return (
    <Animated.ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_SPACE }}
        scrollIndicatorInsets={{ bottom: insets.bottom + TAB_BAR_SPACE }} {...scrollProps}>
      <StretchyHeader scrollY={scrollY} height={HEADER_HEIGHT + insets.top} image={art}>
        <View style={{ paddingHorizontal: space.xl }}>
          <ScreenTitle>Stats</ScreenTitle>
          <Text style={styles.subtitle}>{watched.length ? `${watched.length} films and counting` : 'Your film life in numbers'}</Text>
        </View>
      </StretchyHeader>
      <View style={{ paddingHorizontal: space.xl }}>
      <View style={styles.tiles}>
        <Tile value={String(watched.length)} label="Films watched" />
        <Tile value={avg != null ? `★ ${avg.toFixed(1)}` : '—'} label="Average rating" />
        <Tile value={`${Math.round(minutes / 60)}h`} label="Total watch time" />
        <Tile value={String(thisYear)} label="This year" />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Top genres</Text>
        {genres.length ? genres.map(([g, n], i) => (
          <View key={g} style={styles.genreRow}>
            <Text style={styles.genreName}>{g}</Text>
            <View style={styles.genreTrack}>
              <View style={[styles.genreBar, { width: `${(n / genreMax) * 100}%`, backgroundColor: GENRE_COLORS[i] }]} />
            </View>
            <Text style={styles.genreCount}>{n}</Text>
          </View>
        )) : <Text style={styles.muted}>Log a few films to see your genres.</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>How you rate</Text>
        <View style={styles.bars}>
          {spread.map((n, i) => (
            <View key={i} style={styles.barCol}>
              <View style={[styles.bar, { height: Math.max(2, (n / spreadMax) * 104), backgroundColor: n === spreadMax && n > 0 ? colors.accent : '#4A4A52' }]} />
              <Text style={styles.barLabel}>{(i + 1) / 2}</Text>
            </View>
          ))}
        </View>
      </View>
      </View>
    </Animated.ScrollView>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  subtitle: { fontSize: 15, color: '#D1D1D6', marginTop: 2 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space.lg },
  tile: { width: '48%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg },
  tileValue: { fontSize: 28, fontWeight: '700', color: colors.text },
  tileLabel: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  card: { marginTop: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  cardTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  muted: { color: colors.textSecondary, fontSize: 14 },
  genreRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  genreName: { width: 84, color: colors.text, fontSize: 14 },
  genreTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  genreBar: { height: 8, borderRadius: 4 },
  genreCount: { width: 28, textAlign: 'right', color: colors.textSecondary, fontSize: 13 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 130 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6, height: '100%' },
  bar: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barLabel: { fontSize: 10, color: colors.textSecondary },
});
