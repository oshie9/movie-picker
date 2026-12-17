import { useMemo } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SectionHeader, space } from '@/design';

import { useDiscover } from '../context';
import { CuratedCard } from './card';
import { drawCurated } from './use-curated';

/** Curated Lists: 10 to 12 hand-feeling collections, a new set on every open. Swipe through, tap to open. */
export function CuratedListsSection() {
  const { seed } = useDiscover();
  const { width } = useWindowDimensions();
  const picks = useMemo(() => drawCurated(seed), [seed]);
  const cardW = Math.min(340, Math.round(width * 0.8));
  return (
    <View style={styles.wrap}>
      <SectionHeader title="Curated Lists" subtitle="Collections for every mood. New ones each visit." />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}
        decelerationRate="fast" snapToInterval={cardW + space.md}>
        {picks.map((p) => <CuratedCard key={p.id} pick={p} width={cardW} />)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xxl },
  row: { gap: space.md, paddingHorizontal: space.xl },
});
