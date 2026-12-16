import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PosterTile } from '@/components/poster-tile';
import { colors, fonts, radius, space } from '@/constants/theme';
import { starString, useLog } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

export default function Home() {
  const insets = useSafeAreaInsets();
  const { entries } = useLog();
  const watched = entries.filter((e) => e.status === 'watched');
  const watchlist = entries.filter((e) => e.status === 'watchlist');
  const hero = watchlist[0] ?? watched[0];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: 40 }} contentInsetAdjustmentBehavior="never">
      {hero ? <Hero film={hero} fromWatchlist={hero.status === 'watchlist'} /> : <Welcome top={insets.top} />}
      <Shelf title="Recently logged" films={watched} caption={(f) => starString(f.rating) || 'Watched'} />
      <Shelf title="Your watchlist" films={watchlist} caption={(f) => f.year} muted />
    </ScrollView>
  );
}

function Hero({ film, fromWatchlist }: { film: LogEntry; fromWatchlist: boolean }) {
  const meta = [film.year, film.genres[0]].filter(Boolean).join(' · ');
  return (
    <View style={styles.hero}>
      {film.backdrop || film.poster ? (
        <Image source={film.backdrop ?? film.poster} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : null}
      <LinearGradient
        colors={['rgba(11,11,13,0)', 'rgba(11,11,13,0.85)', colors.background]}
        locations={[0.3, 0.7, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.heroBody}>
        <Text style={styles.eyebrow}>{fromWatchlist ? 'TOP OF YOUR WATCHLIST' : 'LAST LOGGED'}</Text>
        <Text style={styles.heroTitle} numberOfLines={2}>{film.title}</Text>
        <Text style={styles.heroMeta}>{meta}</Text>
        <View style={styles.heroButtons}>
          <Link href="/party" asChild>
            <Pressable style={[styles.button, styles.buttonPrimary]}>
              <Text style={styles.buttonPrimaryText}>Start a party</Text>
            </Pressable>
          </Link>
          <Link href={{ pathname: '/film/[id]', params: { id: film.imdbID } }} asChild>
            <Pressable style={[styles.button, styles.buttonSecondary]}>
              <Text style={styles.buttonSecondaryText}>{fromWatchlist ? 'Details' : 'Rate'}</Text>
            </Pressable>
          </Link>
        </View>
      </View>
    </View>
  );
}

function Welcome({ top }: { top: number }) {
  return (
    <View style={[styles.welcome, { paddingTop: top + 48 }]}>
      <Text style={styles.heroTitle}>Your films, all in one place</Text>
      <Text style={styles.welcomeText}>
        Log what you’ve watched, rate it, and keep a watchlist. Then pick tonight’s film with friends.
      </Text>
      <Link href="/library" asChild>
        <Pressable style={[styles.button, styles.buttonPrimary, { alignSelf: 'flex-start', paddingHorizontal: 24 }]}>
          <Text style={styles.buttonPrimaryText}>Log your first film</Text>
        </Pressable>
      </Link>
    </View>
  );
}

function Shelf({ title, films, caption, muted }: {
  title: string; films: LogEntry[]; caption: (f: LogEntry) => string; muted?: boolean;
}) {
  if (!films.length) return null;
  return (
    <View style={{ marginTop: space.xxl }}>
      <View style={styles.shelfHeader}>
        <Text style={styles.shelfTitle}>{title}</Text>
        <Link href="/library" style={styles.seeAll}>See all</Link>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelfRow}>
        {films.slice(0, 12).map((f) => (
          <PosterTile key={f.imdbID} imdbID={f.imdbID} title={f.title} poster={f.poster} width={124}
            caption={caption(f)} captionColor={muted ? colors.textSecondary : undefined} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  hero: { height: 540, justifyContent: 'flex-end', backgroundColor: colors.surface },
  heroBody: { padding: space.xl, paddingBottom: space.sm },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5, color: colors.accent },
  heroTitle: { fontFamily: fonts.serif, fontSize: 46, lineHeight: 48, color: colors.text, marginTop: space.sm },
  heroMeta: { fontSize: 14, color: '#D1D1D6', marginTop: space.sm },
  heroButtons: { flexDirection: 'row', gap: 10, marginTop: 18 },
  button: { height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', flex: 1 },
  buttonPrimary: { backgroundColor: colors.text },
  buttonPrimaryText: { color: colors.onAccent, fontSize: 15, fontWeight: '700' },
  buttonSecondary: { backgroundColor: colors.surfaceRaised },
  buttonSecondaryText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  welcome: { paddingHorizontal: space.xl, gap: space.lg },
  welcomeText: { fontSize: 16, lineHeight: 23, color: colors.textSecondary },
  shelfHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: space.xl, marginBottom: space.md },
  shelfTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  seeAll: { fontSize: 14, color: colors.textSecondary },
  shelfRow: { gap: space.md, paddingHorizontal: space.xl },
});
