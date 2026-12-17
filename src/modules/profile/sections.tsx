import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { colors, imageCache, ListGroup, ListRow, radius, space, type } from '@/design';
import { starString } from '@/lib/store';
import { ReviewSnippet } from '@/modules/reviews';

import type { ProfileStats } from './stats';

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The last five films you watched, newest first. */
export function RecentlyLogged({ recent }: { recent: ProfileStats['recent'] }) {
  const router = useRouter();
  if (!recent.length) return <Text style={[type.subheadline, styles.empty]}>Films you log show up here.</Text>;
  return (
    <ListGroup>
      {recent.map(({ entry, date }) => (
        <View key={entry.imdbID}>
        <ListRow key={entry.imdbID} title={entry.title} subtitle={entry.year}
          onPress={() => router.push(`/film/${entry.imdbID}`)}
          leading={<View style={styles.thumb}>
            {entry.backdrop ?? entry.poster ? <Image cachePolicy={imageCache} source={entry.backdrop ?? entry.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
          </View>}
          trailing={<View style={styles.trailing}>
            <View style={{ alignItems: 'flex-end' }}>
              {entry.rating ? <Text style={styles.stars}>{starString(entry.rating)}</Text> : null}
              <Text style={type.footnote}>{dateLabel(date)}</Text>
            </View>
            <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textTertiary} />
          </View>} />
        {entry.review ? <View style={styles.review}><ReviewSnippet entry={entry} /></View> : null}
        </View>
      ))}
    </ListGroup>
  );
}

/** Placeholder until achievements are built. */
export function AchievementsEmpty() {
  return (
    <View style={styles.card}>
      <View style={styles.trophy}><SymbolView name="trophy.fill" size={26} tintColor={colors.accent} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.headline}>Achievements are coming</Text>
        <Text style={type.footnote}>Keep logging films. Every one will count toward your first medals.</Text>
      </View>
    </View>
  );
}

function Row({ icon, title, value }: { icon: SFSymbol; title: string; value: string }) {
  return (
    <ListRow title={title}
      leading={<View style={styles.icon}><SymbolView name={icon} size={15} weight="semibold" tintColor={colors.onAccent} /></View>}
      trailing={<Text style={styles.value} numberOfLines={1}>{value}</Text>} />
  );
}

/** Stats, Apple Health style: grouped inset lists with a value on the right of each row. */
export function StatsSection({ s }: { s: ProfileStats }) {
  if (!s.films) return <Text style={[type.subheadline, styles.empty]}>Log a few films and your stats fill in here.</Text>;
  const spreadMax = Math.max(1, ...s.spread);
  const genreMax = s.topGenres[0]?.[1] ?? 1;
  return (
    <View style={{ gap: space.xxl }}>
      <ListGroup header="Watching">
        <Row icon="film" title="Films Watched" value={String(s.films)} />
        <Row icon="arrow.counterclockwise" title="Rewatches" value={String(s.rewatches)} />
        <Row icon="clock" title="Watch Time" value={`${s.hours}h`} />
        <Row icon="calendar" title="This Year" value={plural(s.thisYear, 'film')} />
        <Row icon="flame" title="Longest Streak" value={plural(s.longestStreak, 'day')} />
        <Row icon="chart.bar" title="Busiest Month" value={s.busiestMonth ? `${s.busiestMonth.label} · ${s.busiestMonth.count}` : '–'} />
      </ListGroup>

      <ListGroup header="Taste">
        <Row icon="star" title="Average Rating" value={s.avg != null ? `${s.avg.toFixed(1)} / 5` : '–'} />
        <Row icon="star.fill" title="Five-Star Films" value={String(s.fiveStars)} />
        <Row icon="theatermasks" title="Favourite Genre" value={s.favouriteGenre?.[0] ?? '–'} />
        <Row icon="megaphone" title="Most-Watched Director" value={s.topDirector ? `${s.topDirector[0]} · ${s.topDirector[1]}` : '–'} />
        <Row icon="hourglass" title="Top Decade" value={s.topDecade?.[0] ?? '–'} />
        <Row icon="globe" title="Countries Explored" value={String(s.countries)} />
        <Row icon="square.and.pencil" title="Reviews Written" value={String(s.reviews)} />
      </ListGroup>

      {s.topGenres.length ? (
        <ListGroup header="Top Genres">
          <View style={styles.chart}>
            {s.topGenres.map(([g, n]) => (
              <View key={g} style={styles.genreRow}>
                <Text style={styles.genreName} numberOfLines={1}>{g}</Text>
                <View style={styles.track}><View style={[styles.fill, { width: `${(n / genreMax) * 100}%` }]} /></View>
                <Text style={styles.genreCount}>{n}</Text>
              </View>
            ))}
          </View>
        </ListGroup>
      ) : null}

      <ListGroup header="How You Rate">
        <View style={[styles.chart, styles.bars]}>
          {s.spread.map((n, i) => (
            <View key={i} style={styles.barCol}>
              <View style={[styles.bar, { height: Math.max(3, (n / spreadMax) * 96), opacity: n === spreadMax && n > 0 ? 1 : 0.35 }]} />
              <Text style={styles.barLabel}>{(i + 1) / 2}</Text>
            </View>
          ))}
        </View>
      </ListGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  review: { paddingLeft: 92, paddingRight: space.lg, paddingBottom: space.md, marginTop: -4 },
  empty: { paddingVertical: space.md },
  thumb: { width: 64, height: 40, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceRaised, marginVertical: 2 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stars: { ...type.footnote, color: colors.accent, letterSpacing: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.lg, backgroundColor: colors.surface, borderRadius: radius.md, padding: space.lg },
  trophy: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 29, height: 29, borderRadius: 7, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  value: { ...type.body, color: colors.textSecondary, maxWidth: 190, fontVariant: ['tabular-nums'] },
  chart: { padding: space.lg, gap: space.md },
  genreRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  genreName: { ...type.subheadline, color: colors.text, width: 96 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  genreCount: { ...type.footnote, width: 28, textAlign: 'right', fontVariant: ['tabular-nums'] },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 140 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6, height: '100%' },
  bar: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: colors.accent },
  barLabel: { ...type.caption, fontSize: 10 },
});
