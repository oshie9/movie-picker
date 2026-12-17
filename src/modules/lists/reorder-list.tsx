import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  interpolate,
  interpolateColor,
  scrollTo,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withSpring,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, haptics, PressableScale, radius, spring, type, WatchedMark } from '@/design';
import { starString } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { sized } from './cover';
import type { ListFilm } from './store';

export const ROW = 88;
/** Hold this long before a row lifts, like iOS. */
const LIFT_MS = 240;
/** Auto-scroll zone at the top and bottom of the screen while dragging. */
const EDGE = 90;
const MAX_SCROLL_SPEED = 14;

type Props = {
  films: ListFilm[];
  ranked: boolean;
  editing: boolean;
  /** Your log entry for a film, if logged. */
  entryFor: (f: ListFilm) => LogEntry | undefined;
  onOpen: (f: ListFilm) => void;
  onRemove: (f: ListFilm) => void;
  onReorder: (keys: string[]) => void;
  onDragChange: (dragging: boolean) => void;
  /** The page's scroll view, its offset, the list's y inside it, and the screen height. */
  scrollRef: AnimatedRef<Animated.ScrollView>;
  scrollY: SharedValue<number>;
  contentHeight: SharedValue<number>;
  viewport: { top: number; bottom: number };
};

type Drag = { key: string | null; startY: number; startScroll: number; translation: number; fingerY: number };

/**
 * The films of a list. Hold a row to lift it, drag it into place, and the others glide out of the
 * way on springs, with a tick each time it passes one. Near the screen edge the page scrolls along.
 * Everything during the drag runs on the UI thread.
 */
export function ReorderList(props: Props) {
  const { films, scrollRef, scrollY, contentHeight, viewport, onReorder, onDragChange } = props;
  const order = useMemo(() => films.map((f) => f.key), [films]);
  const positions = useSharedValue<Record<string, number>>({});
  const drag = useSharedValue<Drag>({ key: null, startY: 0, startScroll: 0, translation: 0, fingerY: 0 });
  const dragY = useSharedValue(0);
  const count = films.length;

  useEffect(() => {
    const next: Record<string, number> = {};
    order.forEach((k, i) => { next[k] = i; });
    positions.set(next);
  }, [order, positions]);

  /** Moves the dragged row to under the finger and shifts the rows it passes. */
  const place = (scrollNow: number) => {
    'worklet';
    const d = drag.value;
    if (d.key == null) return;
    const y = Math.min(Math.max(d.startY + d.translation + (scrollNow - d.startScroll), 0), (count - 1) * ROW);
    dragY.set(y);
    const to = Math.round(y / ROW);
    const pos = positions.value;
    const from = pos[d.key];
    if (to === from || from == null) return;
    const next: Record<string, number> = {};
    for (const k in pos) {
      const p = pos[k];
      if (k === d.key) next[k] = to;
      else if (from < to && p > from && p <= to) next[k] = p - 1;
      else if (from > to && p >= to && p < from) next[k] = p + 1;
      else next[k] = p;
    }
    positions.set(next);
    scheduleOnRN(haptics.select);
  };

  // Edge auto-scroll while a row is held near the top or bottom of the screen.
  useFrameCallback(() => {
    const d = drag.value;
    if (d.key == null) return;
    let speed = 0;
    if (d.fingerY < viewport.top + EDGE) speed = -MAX_SCROLL_SPEED * (1 - (d.fingerY - viewport.top) / EDGE);
    else if (d.fingerY > viewport.bottom - EDGE) speed = MAX_SCROLL_SPEED * (1 - (viewport.bottom - d.fingerY) / EDGE);
    if (!speed) return;
    const max = Math.max(0, contentHeight.value - (viewport.bottom - viewport.top));
    const next = Math.min(Math.max(scrollY.value + Math.max(-MAX_SCROLL_SPEED, Math.min(MAX_SCROLL_SPEED, speed)), 0), max);
    if (next === scrollY.value) return;
    scrollTo(scrollRef, 0, next, false);
    scrollY.set(next);
    place(next);
  });

  const finish = () => {
    'worklet';
    const pos = positions.value;
    const keys = Object.keys(pos).sort((a, b) => pos[a] - pos[b]);
    drag.set({ ...drag.value, key: null });
    scheduleOnRN(onDragChange, false);
    const moved = keys.some((k, i) => k !== order[i]);
    scheduleOnRN(haptics.press);
    if (moved) scheduleOnRN(onReorder, keys);
  };

  return (
    <View style={{ height: count * ROW }}>
      {films.map((f, i) => (
        <Row
          key={f.key}
          film={f}
          index={i}
          {...props}
          positions={positions}
          drag={drag}
          dragY={dragY}
          place={place}
          finish={finish}
          onLift={() => onDragChange(true)}
        />
      ))}
    </View>
  );
}

type RowProps = Props & {
  film: ListFilm;
  index: number;
  positions: SharedValue<Record<string, number>>;
  drag: SharedValue<Drag>;
  dragY: SharedValue<number>;
  place: (scrollNow: number) => void;
  finish: () => void;
  onLift: () => void;
};

const Row = memo(function Row({ film, index, ranked, editing, entryFor, onOpen, onRemove, positions, drag, dragY, place, finish, onLift, scrollY }: RowProps) {
  const lift = useSharedValue(0);
  const key = film.key;
  const entry = entryFor(film);

  const pan = usePanGesture({
    activateAfterLongPress: LIFT_MS,
    onActivate: (e) => {
      'worklet';
      const startY = (positions.value[key] ?? index) * ROW;
      drag.set({ key, startY, startScroll: scrollY.value, translation: 0, fingerY: e.absoluteY });
      dragY.set(startY);
      lift.set(withSpring(1, spring.snappy));
      scheduleOnRN(haptics.commit);
      scheduleOnRN(onLift);
    },
    onUpdate: (e) => {
      'worklet';
      if (drag.value.key !== key) return;
      drag.set({ ...drag.value, translation: e.translationY, fingerY: e.absoluteY });
      place(scrollY.value);
    },
    onFinalize: () => {
      'worklet';
      if (drag.value.key !== key) return;
      lift.set(withSpring(0, spring.snappy));
      finish();
    },
  });
  const tap = useTapGesture({
    onActivate: () => {
      'worklet';
      scheduleOnRN(onOpen, film);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const style = useAnimatedStyle(() => {
    const active = drag.value.key === key;
    const slot = (positions.value[key] ?? index) * ROW;
    return {
      top: active ? dragY.value : withSpring(slot, spring.snappy),
      zIndex: active || lift.value > 0.01 ? 10 : 0,
      transform: [{ scale: interpolate(lift.value, [0, 1], [1, 1.035]) }],
      backgroundColor: interpolateColor(lift.value, [0, 1], ['rgba(42,42,46,0)', 'rgba(42,42,46,0.96)']),
      shadowOpacity: interpolate(lift.value, [0, 1], [0, 0.5]),
    };
  });

  const meta = [film.year, film.genres[0]].filter(Boolean).join(' · ');
  const stars = entry?.status === 'watched' ? starString(entry.rating) : '';
  const seen = entry?.status === 'watched';

  return (
    <Animated.View style={[styles.row, style]} entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)}>
      {editing ? (
        <Animated.View entering={FadeIn.duration(180)}>
          <PressableScale haptic="press" onPress={() => onRemove(film)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${film.title}`}>
            <SymbolView name="minus.circle.fill" size={24} tintColor={colors.danger} />
          </PressableScale>
        </Animated.View>
      ) : null}
      <GestureDetector gesture={gesture}>
        <View style={styles.body} accessibilityRole="button" accessibilityLabel={`${ranked ? `${index + 1}. ` : ''}${film.title}`} accessibilityHint="Hold and drag to reorder">
          {ranked ? <Text style={styles.rank}>{index + 1}</Text> : null}
          <View style={styles.thumb}>
            {film.poster ? <Image source={sized(film.poster, 56)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={key} /> : null}
            <WatchedMark imdbID={film.imdbID} title={film.title} year={film.year} size={14} />
          </View>
          <View style={styles.text}>
            <Text style={type.headline} numberOfLines={1}>{film.title}</Text>
            {meta ? <Text style={type.footnote} numberOfLines={1}>{meta}</Text> : null}
            {stars ? (
              <Text style={styles.stars}>{stars}</Text>
            ) : (
              <Text style={styles.unseen}>{seen ? 'Watched' : entry?.status === 'watchlist' ? 'On your watchlist' : 'Not seen yet'}</Text>
            )}
          </View>
          <SymbolView name="line.3.horizontal" size={17} tintColor={colors.textTertiary} />
        </View>
      </GestureDetector>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  row: {
    position: 'absolute', left: 0, right: 0, height: ROW, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 12, borderRadius: radius.lg, shadowColor: '#000', shadowRadius: 20, shadowOffset: { width: 0, height: 10 },
  },
  body: { flex: 1, height: ROW, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rank: { ...type.title3, width: 30, textAlign: 'center', fontVariant: ['tabular-nums'], color: colors.textSecondary },
  thumb: { width: 48, height: 72, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface },
  text: { flex: 1, gap: 2 },
  stars: { ...type.caption, color: colors.accent, letterSpacing: 1 },
  unseen: { ...type.caption, color: colors.textTertiary },
});
