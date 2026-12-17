import { SymbolView } from 'expo-symbols';
import { memo, useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useLog } from '@/lib/store';

import { GlassSurface } from './glass';
import { spring } from './motion';

type Film = { imdbID?: string | null; title?: string | null; year?: string | number | null };

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** True when the film is in the viewing log as watched. Matches IMDb id, else title + year. */
export function useIsWatched({ imdbID, title, year }: Film) {
  const { entries, get } = useLog();
  if (imdbID) return get(imdbID)?.status === 'watched';
  if (!title) return false;
  const t = norm(title);
  const y = year ? String(year).slice(0, 4) : '';
  return entries.some((e) => e.status === 'watched' && norm(e.title) === t && (!y || !e.year || e.year.slice(0, 4) === y));
}

/**
 * Small frosted circle with a thin white checkmark, bottom-right of a poster. Fades in with a light
 * spring. Place inside the poster's clipped box; it positions itself. Pass `size` 14 for thumbnails.
 */
export const WatchedBadge = memo(function WatchedBadge({ visible = true, size = 18 }: { visible?: boolean; size?: number }) {
  const on = useSharedValue(0);
  useEffect(() => {
    on.value = withSpring(visible ? 1 : 0, spring.snappy);
  }, [visible, on]);
  const style = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: 0.85 + 0.15 * on.value }] }));
  const inset = size >= 18 ? 6 : 4;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: inset, bottom: inset }, style]}>
      <GlassSurface intensity={30} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
        <SymbolView name="checkmark" size={size * 0.5} weight="light" tintColor="rgba(255,255,255,0.85)" />
      </GlassSurface>
    </Animated.View>
  );
});

/** Drop-in: shows the badge when the film is in the log as watched, renders nothing otherwise. */
export function WatchedMark({ size, ...film }: Film & { size?: number }) {
  const watched = useIsWatched(film);
  return watched ? <WatchedBadge size={size} /> : null;
}
