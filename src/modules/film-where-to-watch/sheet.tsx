import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';

import { colors, haptics, imageCache, ListGroup, ListRow, PressableScale, radius, Skeleton, space, type } from '@/design';
import { getFilmPageSettings } from '@/modules/film-core';

import {
  availabilityIn, deviceRegion, flagOf, resolveTmdbId, setRegion, useProviderResults, useRegion, useRegionNames,
  type Offer, type WatchTarget,
} from './data';

// ---- Opener (one sheet for the whole app, mounted in the root layout) -------------------------

let pending: WatchTarget | null = null;
const listeners = new Set<() => void>();
const set = (t: WatchTarget | null) => { pending = t; listeners.forEach((fn) => fn()); };

/**
 * Opens the Where to Watch sheet for a film. Returns false when the feature is switched off in
 * Settings, so callers can fall back to their old behaviour.
 */
export function openWhereToWatch(target: WatchTarget): boolean {
  if (!getFilmPageSettings().whereToWatch) return false;
  set(target);
  return true;
}

export function WhereToWatchHost() {
  const target = useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => pending, () => pending);
  const close = () => set(null);
  return (
    <Modal visible={!!target} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      {target ? <Sheet target={target} close={close} /> : null}
    </Modal>
  );
}

// ---- Sheet ------------------------------------------------------------------------------------

function Sheet({ target, close }: { target: WatchTarget; close: () => void }) {
  const [tmdbId, setTmdbId] = useState<number | null | undefined>(target.tmdbId ?? undefined);
  useEffect(() => {
    if (target.tmdbId) return;
    let alive = true;
    resolveTmdbId(target).then((id) => alive && setTmdbId(id)).catch(() => alive && setTmdbId(null));
    return () => { alive = false; };
  }, [target]);

  const results = useProviderResults(tmdbId);
  const region = useRegion();
  const names = useRegionNames();
  const [picking, setPicking] = useState(false);
  const loading = tmdbId === undefined || (tmdbId !== null && results === undefined);
  const a = tmdbId ? availabilityIn(results ?? null, region, tmdbId) : null;
  const nameOf = (c: string) => names[c] ?? c;

  const open = (link: string) => {
    WebBrowser.openBrowserAsync(link, { controlsColor: colors.accent, dismissButtonStyle: 'done' })
      .catch(() => Linking.openURL(link).catch(() => {}));
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.bar}>
        <View style={styles.side} />
        <Text style={type.headline} numberOfLines={1}>{picking ? 'Region' : 'Where to Watch'}</Text>
        <Pressable onPress={picking ? () => setPicking(false) : close} hitSlop={12} style={styles.side} accessibilityRole="button">
          <Text style={styles.done}>Done</Text>
        </Pressable>
      </View>
      <Text style={styles.sub} numberOfLines={1}>{target.title}</Text>

      {picking ? (
        <RegionPicker key="regions" current={region} available={Object.keys(results ?? {})} nameOf={nameOf}
          onPick={(c) => { haptics.select(); setRegion(c); setPicking(false); }} />
      ) : (
        <Animated.View key="offers" entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={styles.grow}>
          <ScrollView contentContainerStyle={styles.content}>
            <PressableScale haptic="select" onPress={() => setPicking(true)} style={styles.regionPill}
              accessibilityRole="button" accessibilityLabel={`Region, ${nameOf(region)}. Change region`}>
              <Text style={styles.flag}>{flagOf(region)}</Text>
              <Text style={styles.regionName} numberOfLines={1}>{nameOf(region)}</Text>
              <SymbolView name="chevron.up.chevron.down" size={12} weight="semibold" tintColor={colors.textSecondary} />
            </PressableScale>

            {loading ? <Loading /> : !a || (!a.stream.length && !a.rent.length && !a.buy.length) ? (
              <Empty failed={tmdbId === null || results === null} />
            ) : (
              <>
                <Group title="Stream" offers={a.stream} start={0} onOpen={() => open(a.link)} />
                <Group title="Rent" offers={a.rent} start={a.stream.length} onOpen={() => open(a.link)} />
                <Group title="Buy" offers={a.buy} start={a.stream.length + a.rent.length} onOpen={() => open(a.link)} />
              </>
            )}

            <Text style={styles.credit}>Data by JustWatch</Text>
          </ScrollView>
        </Animated.View>
      )}
    </View>
  );
}

function Group({ title, offers, start, onOpen }: { title: string; offers: Offer[]; start: number; onOpen: () => void }) {
  if (!offers.length) return null;
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(start, 8) * 30).springify().damping(22).stiffness(220)}>
      <ListGroup header={title} style={styles.group}>
        {offers.map((o) => (
          <ListRow key={o.id} title={o.name} subtitle={o.note ?? undefined} haptic="press" onPress={onOpen}
            accessibilityLabel={`${title} on ${o.name}`}
            leading={o.logo
              ? <Image source={o.logo} cachePolicy={imageCache} style={styles.logo} transition={150} />
              : <View style={[styles.logo, styles.logoEmpty]} />}
            trailing={<SymbolView name="arrow.up.right" size={13} weight="semibold" tintColor={colors.textTertiary} />} />
        ))}
      </ListGroup>
    </Animated.View>
  );
}

function Loading() {
  return (
    <View style={styles.group}>
      <Skeleton width={60} height={12} style={{ marginLeft: space.lg, marginBottom: 8 }} />
      <View style={styles.skeletonCard}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.skeletonRow}>
            <Skeleton width={40} height={40} radius={9} style={styles.skeletonInner} />
            <Skeleton width={i === 1 ? 90 : 130} height={14} style={styles.skeletonInner} />
          </View>
        ))}
      </View>
    </View>
  );
}

function Empty({ failed }: { failed: boolean }) {
  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.empty}>
      <SymbolView name={failed ? 'wifi.slash' : 'play.slash'} size={34} weight="regular" tintColor={colors.textTertiary} />
      <Text style={[type.headline, styles.center]}>{failed ? 'Couldn’t Load Right Now' : 'Not available to stream in your region'}</Text>
      <Text style={[type.footnote, styles.center]}>
        {failed ? 'Check your connection and try again in a moment.' : 'Try another region above, or check back later.'}
      </Text>
    </Animated.View>
  );
}

function RegionPicker({ current, available, nameOf, onPick }: {
  current: string; available: string[]; nameOf: (c: string) => string; onPick: (c: string) => void;
}) {
  const home = deviceRegion();
  const rest = available.filter((c) => c !== home).sort((x, y) => nameOf(x).localeCompare(nameOf(y)));
  const row = (c: string, subtitle?: string) => (
    <ListRow key={c} title={nameOf(c)} subtitle={subtitle} haptic={null} onPress={() => onPick(c)}
      leading={<Text style={styles.flag}>{flagOf(c)}</Text>}
      trailing={c === current ? <SymbolView name="checkmark" size={15} weight="semibold" tintColor={colors.accent} /> : <View />} />
  );
  return (
    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={styles.grow}>
      <ScrollView contentContainerStyle={styles.content}>
        <ListGroup header="Your Region" style={styles.group}>
          {row(home, available.includes(home) ? undefined : 'Nothing for this film here')}
        </ListGroup>
        {rest.length ? <ListGroup header="Available for This Film" style={styles.group}>{rest.map((c) => row(c))}</ListGroup> : null}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl },
  side: { width: 60, alignItems: 'flex-end' },
  done: { ...type.headline, color: colors.accent },
  sub: { ...type.footnote, textAlign: 'center', marginTop: -10, marginBottom: 6, paddingHorizontal: 40 },
  grow: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingBottom: 48 },
  regionPill: {
    alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 14,
    borderRadius: radius.pill, backgroundColor: colors.fill, marginTop: 6, marginBottom: space.lg, maxWidth: '80%',
  },
  flag: { fontSize: 17, lineHeight: 22 },
  regionName: { ...type.subheadline, fontWeight: '600', color: colors.text, flexShrink: 1 },
  group: { marginBottom: space.xl },
  logo: { width: 40, height: 40, borderRadius: 9 },
  logoEmpty: { backgroundColor: colors.surfaceRaised },
  skeletonCard: { backgroundColor: colors.surface, borderRadius: radius.md, paddingVertical: 4 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 10 },
  skeletonInner: { backgroundColor: colors.surfaceRaised },
  empty: { alignItems: 'center', gap: 8, paddingTop: 40, paddingBottom: 32, paddingHorizontal: space.xl },
  center: { textAlign: 'center' },
  credit: { ...type.caption, fontWeight: '500', color: colors.textTertiary, textAlign: 'center', marginTop: space.sm },
});
