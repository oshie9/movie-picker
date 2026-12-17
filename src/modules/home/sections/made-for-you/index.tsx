import { useCallback, useEffect, useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { colors, FadeInContent, SectionHeader, SkeletonShelf, space, type } from '@/design';

import { Poster } from '../../poster';
import { usePosterMenu } from '../../poster-menu';
import { registerFeedRow, type FeedFilm, type FeedRow } from '../../use-home-feed';
import { hash, rng, weightedShuffle } from '../../shuffle';
import { useDiscover } from '../context';
import { useTodayPickId } from '../pick-of-the-day/use-pick';
import { useSmartTaste } from '../use-smart-taste';

const W = 132;
const LIST_PERF = { initialNumToRender: 4, maxToRenderPerBatch: 4, windowSize: 5, removeClippedSubviews: true } as const;
const getItemLayout = (_: unknown, index: number) => ({ length: W + space.md, offset: (W + space.md) * index, index });

/** The quiet line under a poster: why it's here. */
export function becauseLine(f: FeedFilm): string {
  if (f.outside) return 'Something different';
  if (f.reason) return f.reason;
  const b = f.because;
  if (!b) return f.year;
  return `Because you ${(b.rating ?? 0) >= 4.5 || b.favorite ? 'loved' : 'liked'} ${b.title}`;
}

/**
 * Made for You: your taste-ranked picks (the Top Picks row, through sections/engine.ts in Pass 2),
 * each with a quiet "Because you loved X" line. Never repeats today's Pick of the Day.
 */
export function MadeForYouSection() {
  const { feed, seed } = useDiscover();
  const menu = usePosterMenu();
  const pickId = useTodayPickId();
  const smart = useSmartTaste('madeForYou');
  const source = feed.rows.find((r): r is FeedRow => typeof r !== 'string' && r.id === 'top-picks');
  const row = useMemo<FeedRow | null>(() => {
    if (smart.films) {
      // The engine's best 30, gently reordered per open so it feels fresh while the closest matches lead.
      const top = smart.films.filter((f) => f.tmdbId !== pickId).slice(0, 30);
      const films = weightedShuffle(top, (_, i) => Math.exp(-i / 10), rng(seed ^ hash('made-for-you'))).slice(0, 20);
      return { id: 'made-for-you', title: 'Made for You', caption: 'because', films };
    }
    if (smart.loading) return null;
    return source
      ? { id: 'made-for-you', title: 'Made for You', caption: 'because', films: source.films.filter((f) => f.tmdbId !== pickId) }
      : null;
  }, [smart.films, smart.loading, source, pickId, seed]);

  useEffect(() => { if (row) registerFeedRow(row); }, [row]);

  const renderItem = useCallback(({ item: f }: { item: FeedFilm }) => (
    <View style={{ width: W }}>
      <Poster tmdbId={f.tmdbId} title={f.title} year={f.year} poster={f.poster} width={W}
        onLongPress={menu ? () => menu.open(f) : undefined} />
      <Text style={styles.because} numberOfLines={2}>{becauseLine(f)}</Text>
    </View>
  ), [menu]);

  if (!row) return feed.loading || smart.loading ? <SkeletonShelf posterWidth={W} /> : null;
  if (row.films.length < 3) return null;
  return (
    <FadeInContent style={styles.shelf}>
      <SectionHeader title="Made for You" subtitle="Based on your ratings and favourites."
        seeAll={row.films.length > 6 ? { pathname: '/home/[row]', params: { row: row.id } } : undefined} />
      <FlatList horizontal data={row.films} keyExtractor={(f) => String(f.tmdbId)} renderItem={renderItem}
        getItemLayout={getItemLayout} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}
        decelerationRate="fast" snapToInterval={W + space.md} {...LIST_PERF} />
    </FadeInContent>
  );
}

const styles = StyleSheet.create({
  shelf: { marginTop: space.xxl },
  row: { gap: space.md, paddingHorizontal: space.xl },
  because: { ...type.caption, fontWeight: '500', color: colors.textTertiary, marginTop: 6 },
});
