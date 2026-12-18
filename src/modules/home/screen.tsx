import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, haptics } from '@/design';

import { markSeen } from './memory';
import type { Mood } from './moods';
import { PosterMenuProvider } from './poster-menu';
import { SectionBoundary } from './sections/boundary';
import { DiscoverContext, type DiscoverState } from './sections/context';
import { DISCOVER_SECTIONS, isSectionOn } from './sections/registry';
import { useSectionSwitches } from './sections/store';
import { useHomeFeed } from './use-home-feed';

/** Sections arrive one after another on a soft spring, the way Apple's pages settle in. */
const entrance = (i: number) => FadeInUp.springify().damping(22).stiffness(170).mass(0.9).delay(70 + i * 65);

/**
 * The Discover tab, built from independent sections (sections/registry.ts): SeenIt header, Pick of
 * the Day, Made for You, Curated Lists, Explore by Decade, Browse Genres, More to Explore. Each one
 * can be switched off in Settings > Discover, and each sits in its own error boundary.
 * The old full-bleed Tonight hero (tonight-hero.tsx), banner (hero.tsx) and Surprise Me are kept but unused.
 */
export function HomeScreen() {
  return <PosterMenuProvider><Discover /></PosterMenuProvider>;
}

function Discover() {
  const insets = useSafeAreaInsets();
  const switches = useSectionSwitches();
  const sections = useMemo(() => DISCOVER_SECTIONS.filter((s) => isSectionOn(s, switches)), [switches]);
  const enabled = useMemo(() => new Set(sections.map((s) => s.id)), [sections]);
  const [mood, setMood] = useState<Mood | null>(null);
  // A new seed on every open and pull to refresh gives a fresh mix of rows and curated lists.
  const [seed, setSeed] = useState(() => Date.now());
  const feed = useHomeFeed(enabled.has('moods') ? mood : null, seed);

  // Remember what this open showed, once rows have loaded, so the next open leans to new films.
  const marked = useRef<number | null>(null);
  useEffect(() => {
    if (feed.loading || marked.current === seed || !feed.shownIds.length) return;
    marked.current = seed;
    markSeen(feed.shownIds);
  }, [feed.loading, feed.shownIds, seed]);

  const refresh = () => { haptics.select(); setSeed(Date.now()); };
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const ctx = useMemo<DiscoverState>(() => ({ feed, seed, scrollY, mood, setMood, enabled }), [feed, seed, scrollY, mood, enabled]);

  return (
    <DiscoverContext.Provider value={ctx}>
      <Animated.ScrollView ref={scrollRef} style={styles.screen}
        contentContainerStyle={{ paddingTop: enabled.has('header') ? 0 : insets.top, paddingBottom: insets.bottom + 80 }}
        contentInsetAdjustmentBehavior="never" scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={colors.text} progressViewOffset={insets.top} />}>
        {sections.map((s, i) => {
          // The header floats over a full-bleed section right under it (Pick of the Day's artwork).
          if (s.id === 'header' && sections[i + 1]?.fullBleed) return null;
          const Header = sections[i - 1]?.id === 'header' && s.fullBleed ? sections[i - 1].component : null;
          return (
            <SectionBoundary key={s.id} id={s.id}>
              <Animated.View entering={entrance(i)}>
                <s.component />
                {Header ? (
                  <View style={styles.floatingHeader} pointerEvents="box-none">
                    <SectionBoundary id="header"><Header /></SectionBoundary>
                  </View>
                ) : null}
              </Animated.View>
            </SectionBoundary>
          );
        })}
        {sections.length ? null : <View style={{ height: insets.top }} />}
      </Animated.ScrollView>
    </DiscoverContext.Provider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  floatingHeader: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
});
