import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StretchyHeader, useStretchyScroll } from '@/components/stretchy-header';
import { Button, colors, IconButton, ListGroup, ListRow, PressableScale, size, space, type } from '@/design';
import { useAccount } from '@/lib/account';
import { useLog } from '@/lib/store';

import { Avatar } from './avatar';
import { choosePhoto } from './photo';
import { profileStats } from './stats';
import { useProfile } from './store';
import { TopFive } from './top-five';
import { useBackfill } from './use-backfill';

const BANNER_HEIGHT = 300;
// The tab bar floats over the page, so leave room under the last section.
const TAB_BAR_SPACE = 80;

export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { entries } = useLog();
  const { profile: account } = useAccount();
  const profile = useProfile();
  const { scrollY, scrollProps } = useStretchyScroll();
  useBackfill();

  const name = account?.name ?? profile.name ?? 'You';
  const stats = profileStats(entries);
  // No chosen banner yet: your highest-rated film's backdrop (favourites win ties).
  const fallbackBanner = entries
    .filter((e) => e.status === 'watched' && e.backdrop)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(b.favorite) - Number(a.favorite))[0]?.backdrop ?? null;
  const banner = profile.banner?.backdrop ?? fallbackBanner;

  return (
    <View style={styles.screen}>
      <Animated.ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_SPACE }}
        scrollIndicatorInsets={{ bottom: insets.bottom + TAB_BAR_SPACE }} {...scrollProps}>
        <StretchyHeader scrollY={scrollY} height={BANNER_HEIGHT + insets.top} image={banner}>
          <View style={styles.identity}>
            <PressableScale onPress={() => choosePhoto(profile.photo)} accessibilityRole="button" accessibilityLabel="Change profile photo">
              <Avatar photo={profile.photo} name={name} diameter={88} />
            </PressableScale>
            <View style={styles.nameBlock}>
              <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>{name}</Text>
              {account?.friend_code ? <Text style={styles.handle}>Friend code {account.friend_code}</Text> : null}
              {profile.bio ? <Text style={styles.bio} numberOfLines={2}>{profile.bio}</Text> : null}
            </View>
          </View>
        </StretchyHeader>

        <View style={styles.statRow}>
          <Stat value={String(stats.films)} label="Films" />
          <Stat value={stats.avg != null ? stats.avg.toFixed(1) : '–'} label="Avg Rating" star={stats.avg != null} />
          <Stat value={`${stats.hours}h`} label="Watch Time" />
          <Stat value={String(stats.thisYear)} label="This Year" last />
        </View>

        <View style={styles.gutter}>
          <Button title="Edit Profile" icon="pencil" variant="secondary" onPress={() => router.push('/profile/edit')} haptic="tap" />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={type.title3}>Top 5</Text>
            <PressableScale haptic="select" hitSlop={10} onPress={() => router.push('/profile/favourites')}
              accessibilityRole="button" accessibilityLabel="Edit your Top 5">
              <Text style={styles.edit}>Edit</Text>
            </PressableScale>
          </View>
          <TopFive films={profile.top5} />
        </View>

        <View style={[styles.section, styles.gutter]}>
          <ListGroup>
            <ListRow title="Stats" subtitle="Top genres and how you rate" onPress={() => router.push('/stats')}
              leading={<SymbolView name="chart.bar.fill" size={20} tintColor={colors.accent} />} />
          </ListGroup>
        </View>
      </Animated.ScrollView>

      <View style={[styles.topBar, { top: insets.top + space.sm }]}>
        <IconButton icon="photo.on.rectangle" accessibilityLabel="Choose banner" haptic="tap"
          onPress={() => router.push({ pathname: '/profile/pick', params: { mode: 'banner' } })} />
        <IconButton icon="gearshape" accessibilityLabel="Settings" haptic="tap" onPress={() => router.push('/settings')} />
      </View>
    </View>
  );
}

function Stat({ value, label, star, last }: { value: string; label: string; star?: boolean; last?: boolean }) {
  return (
    <View style={[styles.stat, !last && styles.statDivider]}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {star ? <Text style={{ color: colors.accent }}>★ </Text> : null}{value}
      </Text>
      <Text style={type.footnote} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  gutter: { paddingHorizontal: size.gutter },
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: size.gutter },
  nameBlock: { flex: 1, gap: 2 },
  name: { ...type.largeTitle, letterSpacing: -0.4 },
  handle: { ...type.subheadline, color: colors.metaOnArt },
  bio: { ...type.footnote, color: colors.textOnArt, marginTop: 2 },
  statRow: { flexDirection: 'row', paddingHorizontal: size.gutter, marginTop: space.lg, marginBottom: space.lg },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: colors.separator },
  statValue: { ...type.title2, fontVariant: ['tabular-nums'] },
  section: { marginTop: space.xxl },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: size.gutter, marginBottom: space.lg },
  edit: { ...type.subheadline, color: colors.accent },
  topBar: { position: 'absolute', right: size.gutter, flexDirection: 'row', gap: space.md },
});
