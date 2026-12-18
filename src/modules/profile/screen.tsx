import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Animated, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StretchyHeader, useStretchyScroll } from '@/components/stretchy-header';
import { colors, GlassSurface, IconButton, PressableScale, size, space, type } from '@/design';
import { useAccount } from '@/lib/account';
import { useLog } from '@/lib/store';
import { achievementCount, AchievementsRow } from '@/modules/achievements';

import { Avatar } from './avatar';
import { CountUp } from './count-up';
import { choosePhoto } from './photo';
import { RecentlyLogged, StatsSection } from './sections';
import { profileStats } from './stats';
import { useProfile } from './store';
import { Favourites } from './favourites';
import { useBackfill } from './use-backfill';

// The tab bar floats over the page, so leave room under the last section.
const TAB_BAR_SPACE = 80;
const AVATAR = 88;
const BAR = 44;

export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const { entries } = useLog();
  const { profile: account } = useAccount();
  const profile = useProfile();
  const { scrollY, scrollProps } = useStretchyScroll();
  useBackfill();

  // About a quarter of the screen, status bar included.
  const bannerH = Math.round(height * 0.25);
  const name = account?.name ?? profile.name ?? 'You';
  const s = useMemo(() => profileStats(entries), [entries]);
  const trophies = useMemo(() => achievementCount(entries), [entries]);
  // No chosen banner yet: your highest-rated film's backdrop (favourites win ties).
  const fallbackBanner = entries
    .filter((e) => e.status === 'watched' && e.backdrop)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(b.favorite) - Number(a.favorite))[0]?.backdrop ?? null;
  const banner = profile.banner?.backdrop ?? fallbackBanner;

  // The top bar frosts in as the banner leaves, then your name slides up into it.
  const barOpacity = scrollY.interpolate({ inputRange: [bannerH - insets.top - BAR - 30, bannerH - insets.top - BAR], outputRange: [0, 1], extrapolate: 'clamp' });
  const nameIn = bannerH + 10;
  const titleOpacity = scrollY.interpolate({ inputRange: [nameIn, nameIn + 30], outputRange: [0, 1], extrapolate: 'clamp' });
  const titleY = scrollY.interpolate({ inputRange: [nameIn, nameIn + 30], outputRange: [10, 0], extrapolate: 'clamp' });

  const share = () => {
    const favs = profile.favourites.map((f) => `${f.imdbID === profile.crowned ? '★' : '•'} ${f.title}`);
    const lines = [`${name} on Movie Picker`, `${s.films} films watched${s.avg != null ? ` · ${s.avg.toFixed(1)}★ average` : ''}`];
    if (favs.length) lines.push('', 'Favourites:', ...favs);
    Share.share({ message: lines.join('\n') }).catch(() => {});
  };

  return (
    <View style={styles.screen}>
      <Animated.ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_SPACE }}
        scrollIndicatorInsets={{ top: insets.top + BAR, bottom: insets.bottom + TAB_BAR_SPACE }} {...scrollProps}>
        <StretchyHeader scrollY={scrollY} height={bannerH} image={banner} />

        <View style={styles.identity}>
          <PressableScale onPress={() => choosePhoto(profile.photo)} accessibilityRole="button" accessibilityLabel="Change profile photo">
            <Avatar photo={profile.photo} name={name} diameter={AVATAR} />
          </PressableScale>
          <View style={styles.nameBlock}>
            <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>{name}</Text>
            {account?.friend_code ? <Text style={type.subheadline}>Friend code {account.friend_code}</Text> : null}
          </View>
          <PressableScale onPress={() => router.push('/profile/edit')} style={styles.editPill} accessibilityRole="button" accessibilityLabel="Edit Profile">
            <Text style={styles.editPillText}>Edit Profile</Text>
          </PressableScale>
        </View>
        {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}

        <View style={styles.statRow}>
          <Stat label="Films Watched"><CountUp value={s.films} style={styles.statValue} /></Stat>
          <Stat label="Average Rating">{s.avg != null ? <CountUp value={s.avg} decimals={1} style={styles.statValue} /> : <Text style={styles.statValue}>–</Text>}</Stat>
          <Stat label="Watch Time"><CountUp value={s.hours} suffix="h" style={styles.statValue} /></Stat>
          <Stat label="Achievements" last><CountUp value={trophies} style={styles.statValue} /></Stat>
        </View>

        <Section title="Favourites" action={{ label: 'Edit', onPress: () => router.push('/profile/favourites') }}>
          <Favourites films={profile.favourites} crowned={profile.crowned} />
        </Section>
        <Section title="Recently Logged" inset><RecentlyLogged recent={s.recent} /></Section>
        <Section title="Achievements"><AchievementsRow /></Section>
        <Section title="Stats" inset><StatsSection s={s} /></Section>
      </Animated.ScrollView>

      <View style={[styles.topBar, { height: insets.top + BAR, paddingTop: insets.top }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: barOpacity }]} pointerEvents="none">
          <GlassSurface style={StyleSheet.absoluteFill} edge={false} />
          <View style={styles.barEdge} />
        </Animated.View>
        <Animated.Text style={[styles.barTitle, { opacity: titleOpacity, transform: [{ translateY: titleY }] }]} numberOfLines={1}>{name}</Animated.Text>
        <IconButton icon="square.and.arrow.up" accessibilityLabel="Share profile" haptic="tap" onPress={share} style={styles.shareButton} />
        <IconButton icon="gearshape.fill" accessibilityLabel="Settings" haptic="tap" onPress={() => router.push('/profile/settings')} style={styles.settingsButton} />
      </View>
    </View>
  );
}

function Section({ title, action, inset, children }: {
  title: string; action?: { label: string; onPress: () => void }; inset?: boolean; children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={type.title2}>{title}</Text>
        {action ? (
          <PressableScale haptic="select" hitSlop={10} onPress={action.onPress} accessibilityRole="button" accessibilityLabel={`${action.label} ${title}`}>
            <Text style={styles.action}>{action.label}</Text>
          </PressableScale>
        ) : null}
      </View>
      <View style={inset ? styles.gutter : null}>{children}</View>
    </View>
  );
}

function Stat({ label, last, children }: { label: string; last?: boolean; children: React.ReactNode }) {
  return (
    <View style={[styles.stat, !last && styles.statDivider]}>
      {children}
      <Text style={styles.statLabel} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  gutter: { paddingHorizontal: size.gutter },
  identity: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, paddingHorizontal: size.gutter, marginTop: -AVATAR / 2 },
  nameBlock: { flex: 1, paddingBottom: 6 },
  name: { ...type.title1, letterSpacing: -0.4 },
  bio: { ...type.subheadline, color: colors.textOnArt, paddingHorizontal: size.gutter, marginTop: space.md },
  editPill: { height: size.buttonSmall, paddingHorizontal: 14, borderRadius: size.buttonSmall / 2, backgroundColor: colors.fill, justifyContent: 'center', marginBottom: 8 },
  editPillText: { ...type.subheadline, fontWeight: '600', color: colors.text },
  statRow: { flexDirection: 'row', paddingHorizontal: size.gutter - space.sm, marginTop: space.xl },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  statDivider: { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: colors.separator },
  statValue: { ...type.title2, fontWeight: '700' },
  statLabel: { ...type.caption, fontWeight: '400' },
  section: { marginTop: space.xxl + space.sm },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: size.gutter, marginBottom: space.md },
  action: { ...type.body, color: colors.accent },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  barEdge: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.separator },
  barTitle: { ...type.headline },
  shareButton: { position: 'absolute', right: size.gutter + size.iconButton + space.sm, bottom: (BAR - size.iconButton) / 2 },
  settingsButton: { position: 'absolute', right: size.gutter, bottom: (BAR - size.iconButton) / 2 },
});
