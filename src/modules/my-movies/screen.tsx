import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePinchGesture } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, haptics, size, spring, type } from '@/design';
import { WatchlistRouletteButton } from '@/modules/find-tonight';
import { filmFromLog, ListsCollection, openAddToList, useListsEnabled } from '@/modules/lists';
import { useLog } from '@/lib/store';
import type { LogEntry } from '@/lib/types';

import { useAverageRatings } from './average-ratings';
import { Backdrop } from './backdrop';
import { DEFAULT_FILTER, FilterPills, type Filter } from './filter-pills';
import { MyMoviesHeader } from './header';
import { FilmListRow } from './list-row';
import { PosterCard } from './poster-card';
import { QuickLog } from './quick-log';
import { SelectionBar } from './selection-bar';
import {
  GRID_COLUMNS,
  GRID_SIZES,
  hasVisibleInfo,
  setMyMoviesSetting,
  useMyMoviesSettings,
  type GridSize,
} from './settings';
import { sortFilms } from './sort';

const SIDE = 12;
const GAP = 8;
/** How far a pinch must open or close (as a scale) to move one grid size. */
const STEP_OUT = 1.22;
const STEP_IN = 1 / STEP_OUT;

export function MyMoviesScreen() {
  const insets = useSafeAreaInsets();
  const { entries } = useLog();
  const scrollY = useSharedValue(0);
  const [quickLog, setQuickLog] = useState(false);
  const glow = entries.find((e) => e.backdrop || e.poster);

  return (
    <GestureHandlerRootView style={styles.screen}>
      <Backdrop image={glow ? glow.backdrop ?? glow.poster : null} scrollY={scrollY} />
      <Grid scrollY={scrollY} topInset={insets.top + 12} onQuickLog={() => setQuickLog(true)} />
      <QuickLog visible={quickLog} onClose={() => setQuickLog(false)} />
    </GestureHandlerRootView>
  );
}

/** Watchlist is its own list: watchlist films never show under Watched or Favourites. */
function matches(e: LogEntry, f: Filter) {
  if (f === 'Watchlist') return e.status === 'watchlist';
  if (e.status === 'watchlist') return false;
  return f === 'All' || (f === 'Watched' && e.status === 'watched') || (f === 'Favourites' && e.favorite);
}

const decadeOf = (year: string) => {
  const y = parseInt(year, 10);
  return Number.isFinite(y) ? Math.floor(y / 10) * 10 : null;
};

type GridProps = { scrollY: SharedValue<number>; topInset: number; onQuickLog: () => void };

/** The title scrolls with the grid, so pulling down moves the whole page and stretches the backdrop. */
function Grid({ scrollY, topInset, onQuickLog }: GridProps) {
  const { entries } = useLog();
  const insets = useSafeAreaInsets();
  const settings = useMyMoviesSettings();
  const [picked, setPicked] = useState<Filter>(DEFAULT_FILTER);
  const listsOn = useListsEnabled();
  // Lists switched off in Settings while its tab was open: fall back to the first tab.
  const filter = !listsOn && picked === 'Lists' ? DEFAULT_FILTER : picked;
  const showingLists = filter === 'Lists';

  // Hold a poster to start selecting (Lists module): tap more, then Add to List.
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const selecting = selected != null;
  const onHold = useCallback((id: string) => { haptics.commit(); setSelected(new Set([id])); }, []);
  const onToggle = useCallback((id: string) => {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);
  const setFilter = (f: Filter) => { setSelected(null); setPicked(f); };
  const { width } = useWindowDimensions();
  const { gridSize, filterGenre, filterDecade } = settings;
  const columns = GRID_COLUMNS[gridSize];
  const cell = Math.floor((width - SIDE * 2 - GAP * (columns - 1)) / columns);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });

  // Choices for the filter menu come from your own log.
  const { genres, decades } = useMemo(() => {
    const g = new Set<string>();
    const d = new Set<number>();
    for (const e of entries) {
      e.genres.forEach((x) => g.add(x));
      const dec = decadeOf(e.year);
      if (dec != null) d.add(dec);
    }
    return { genres: [...g].sort(), decades: [...d].sort((a, b) => b - a) };
  }, [entries]);

  const filtered = useMemo(
    () =>
      entries.filter(
        (e) =>
          matches(e, filter) &&
          (filterGenre == null || e.genres.includes(filterGenre)) &&
          (filterDecade == null || decadeOf(e.year) === filterDecade),
      ),
    [entries, filter, filterGenre, filterDecade],
  );
  const ids = useMemo(() => filtered.map((f) => f.imdbID), [filtered]);
  const watchlistCount = useMemo(() => entries.filter((e) => e.status === 'watchlist').length, [entries]);
  const needAverages =
    (hasVisibleInfo(settings) && settings.showAverageRating) || settings.sortKey === 'imdbRating' || gridSize === 'list';
  const averages = useAverageRatings(ids, needAverages);
  const films = useMemo(
    () => sortFilms(filtered, settings.sortKey, settings.sortDir, (id) => averages[id]?.r),
    [filtered, settings.sortKey, settings.sortDir, averages],
  );

  // Pinch: the grid follows your fingers a little, and each time it opens or closes far enough it
  // snaps one size with a haptic tick, like Photos.
  const [fadeIn, setFadeIn] = useState(false);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (fadeTimer.current) clearTimeout(fadeTimer.current); }, []);
  const sizeIndex = useSharedValue(GRID_SIZES.indexOf(gridSize));
  useEffect(() => { sizeIndex.set(GRID_SIZES.indexOf(gridSize)); }, [gridSize, sizeIndex]);

  const step = useCallback((next: number) => {
    const s = GRID_SIZES[next] as GridSize;
    haptics.select();
    setFadeIn(true);
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    fadeTimer.current = setTimeout(() => setFadeIn(false), 400);
    setMyMoviesSetting('gridSize', s);
  }, []);

  const live = useSharedValue(1);
  const base = useSharedValue(1);
  const pinch = usePinchGesture({
    onActivate: () => {
      'worklet';
      base.set(1);
    },
    onUpdate: (e) => {
      'worklet';
      const rel = e.scale / base.value;
      live.set(Math.min(1.06, Math.max(0.94, 1 + (rel - 1) * 0.25)));
      const i = sizeIndex.value;
      if (rel > STEP_OUT && i > 0) {
        sizeIndex.set(i - 1);
        base.set(e.scale);
        live.set(0.97);
        scheduleOnRN(step, i - 1);
      } else if (rel < STEP_IN && i < GRID_SIZES.length - 1) {
        sizeIndex.set(i + 1);
        base.set(e.scale);
        live.set(1.03);
        scheduleOnRN(step, i + 1);
      }
    },
    onFinalize: () => {
      'worklet';
      live.set(withSpring(1, spring.snappy));
    },
  });
  const liveStyle = useAnimatedStyle(() => ({ transform: [{ scale: live.get() }] }));

  const refinement = [filterGenre, filterDecade != null ? `${filterDecade}s` : null].filter(Boolean).join(' · ') || null;

  const header: ReactNode = (
    <View style={styles.pills}>
      <View style={styles.listHeader}>
        <MyMoviesHeader genres={genres} decades={decades} onQuickLog={onQuickLog} />
      </View>
      <FilterPills
        value={filter}
        onChange={setFilter}
        inset={size.gutter}
        refinement={refinement}
        onClearRefinement={() => {
          setMyMoviesSetting('filterGenre', null);
          setMyMoviesSetting('filterDecade', null);
        }}
        showLists={listsOn}
      />
      {filter === 'Watchlist' ? <WatchlistRouletteButton count={watchlistCount} /> : null}
    </View>
  );

  const list = gridSize === 'list';
  const entering = useMemo(() => (fadeIn ? FadeIn.duration(220) : undefined), [fadeIn]);

  // Stable between renders, so rows only redraw when something they show changes.
  const renderItem = useCallback(
    ({ item }: { item: LogEntry }) => (
      <Animated.View entering={entering}>
        {list ? (
          <FilmListRow entry={item} averageRating={averages[item.imdbID]?.r} />
        ) : (
          <PosterCard
            entry={item}
            averageRating={averages[item.imdbID]?.r}
            settings={settings}
            width={cell}
            selecting={selecting}
            selected={selected?.has(item.imdbID) ?? false}
            onToggle={onToggle}
            onHold={listsOn ? onHold : undefined}
          />
        )}
      </Animated.View>
    ),
    [entering, list, averages, settings, cell, selecting, selected, onToggle, onHold, listsOn],
  );

  if (showingLists) {
    return <ListsCollection header={header} onScroll={onScroll} contentStyle={{ paddingTop: topInset, paddingBottom: insets.bottom + 80 }} />;
  }

  const addSelected = () => {
    const chosen = films.filter((f) => selected?.has(f.imdbID)).map(filmFromLog);
    setSelected(null);
    openAddToList(chosen);
  };

  return (
    <>
    <GestureDetector gesture={pinch}>
      <Animated.View style={[styles.fill, liveStyle]}>
        <Animated.FlatList
          key={gridSize}
          data={films}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyExtractor={(f) => f.imdbID}
          numColumns={columns}
          columnWrapperStyle={columns > 1 ? styles.column : undefined}
          contentContainerStyle={[
            list ? styles.listContent : styles.grid,
            { paddingTop: topInset, paddingBottom: insets.bottom + 80 },
          ]}
          contentInsetAdjustmentBehavior="never"
          // Smooth scrolling: draw a couple of screens ahead and drop what's far off-screen.
          initialNumToRender={columns * 6}
          maxToRenderPerBatch={columns * 4}
          windowSize={9}
          removeClippedSubviews
          ListHeaderComponent={header}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {entries.length ? emptyText(filter, refinement) : 'Tap + to find and log your first film.'}
            </Text>
          }
          renderItem={renderItem}
          extraData={selected}
        />
      </Animated.View>
    </GestureDetector>
    {selecting ? <SelectionBar count={selected.size} onCancel={() => setSelected(null)} onAdd={addSelected} /> : null}
    </>
  );
}

function emptyText(f: Filter, refinement: string | null) {
  if (refinement) return `No ${f.toLowerCase()} films match ${refinement}.`;
  if (f === 'Watchlist') return 'Your watchlist is empty. Tap + to add films you want to see.';
  if (f === 'Favourites') return 'Tap the heart on a film to add it here.';
  return 'Nothing here yet.';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  listHeader: { paddingHorizontal: size.gutter, marginBottom: 14 },
  pills: { marginHorizontal: -SIDE, marginBottom: 16 },
  grid: { paddingHorizontal: SIDE, gap: GAP + 2 },
  listContent: { paddingHorizontal: SIDE, gap: 12 },
  column: { gap: GAP, justifyContent: 'flex-start' },
  empty: { ...type.subheadline, textAlign: 'center', marginTop: 40, paddingHorizontal: size.gutter },
});
