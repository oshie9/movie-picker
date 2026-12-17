import { SymbolView } from 'expo-symbols';
import { memo, useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useLog } from '@/lib/store';

import { useBadgesEnabled } from './badge-setting';
import { GlassSurface } from './glass';
import { spring } from './motion';

type Film = { imdbID?: string | null; title?: string | null; year?: string | number | null };

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The film's state in the viewing log. Matches IMDb id, else title + year. */
export function useFilmStatus({ imdbID, title, year }: Film): 'watched' | 'watchlist' | null {
  const { entries, get } = useLog();
  if (imdbID) return get(imdbID)?.status ?? null;
  if (!title) return null;
  const t = norm(title);
  const y = year ? String(year).slice(0, 4) : '';
  const hit = entries.find((e) => norm(e.title) === t && (!y || !e.year || e.year.slice(0, 4) === y));
  return hit?.status ?? null;
}

/** True when the film is in the viewing log as watched. */
export function useIsWatched(film: Film) {
  return useFilmStatus(film) === 'watched';
}

/**
 * Small frosted circle with a thin white checkmark, bottom-right of a poster. Fades in with a light
 * spring. Place inside the poster's clipped box; it positions itself. Pass `size` 14 for thumbnails.
 */
export const WatchedBadge = memo(function WatchedBadge({ visible = true, size = 18, symbol = 'checkmark' }: { visible?: boolean; size?: number; symbol?: 'checkmark' | 'bookmark.fill' }) {
  const allowed = useBadgesEnabled();
  const on = useSharedValue(0);
  useEffect(() => {
    on.value = withSpring(visible && allowed ? 1 : 0, spring.snappy);
  }, [visible, allowed, on]);
  const style = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: 0.85 + 0.15 * on.value }] }));
  const inset = size >= 18 ? 6 : 4;
  if (!allowed) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: inset, bottom: inset }, style]}>
      <GlassSurface intensity={30} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
        <SymbolView name={symbol} size={size * 0.5} weight="light" tintColor="rgba(255,255,255,0.85)" />
      </GlassSurface>
    </Animated.View>
  );
});

/** Drop-in: a check for watched films, a small bookmark for watchlist films, nothing otherwise. */
export function WatchedMark({ size, ...film }: Film & { size?: number }) {
  const status = useFilmStatus(film);
  if (!status) return null;
  return <WatchedBadge size={size} symbol={status === 'watched' ? 'checkmark' : 'bookmark.fill'} />;
}
