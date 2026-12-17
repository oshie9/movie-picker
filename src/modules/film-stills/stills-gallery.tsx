import { Image } from 'expo-image';
import { useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { colors, FadeInContent, PressableScale, Skeleton, radius, SectionHeader, space, TILE_PRESS_SCALE, imageCache } from '@/design';
import { useFilmExtras, useFilmPageSettings } from '@/modules/film-core';

import { StillViewer } from './still-viewer';

const GAP = 10;

/** "Stills": swipeable frames from the film, for when you can't play a trailer. Tap one to view full screen. */
export function StillsGallery({ imdbID }: { imdbID: string }) {
  const { stills: enabled } = useFilmPageSettings();
  const extras = useFilmExtras(imdbID);
  const stills = extras?.stills;
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState<number | null>(null);
  // Show a slice of the next still so the row reads as swipeable.
  const cardW = Math.round(width - space.xl * 2 - 36);
  const cardH = Math.round(cardW * 9 / 16);
  if (!enabled) return null;
  if (extras === undefined) {
    return (
      <View style={styles.wrap} accessibilityElementsHidden>
        <SectionHeader title="Stills" />
        <View style={[styles.list, styles.skeletonRow]}>
          <Skeleton width={cardW} height={cardH} radius={radius.md} />
          <Skeleton width={cardW} height={cardH} radius={radius.md} />
        </View>
      </View>
    );
  }
  if (!stills?.length) return null;
  return (
    <FadeInContent style={styles.wrap}>
      <SectionHeader title="Stills" />
      <FlatList horizontal data={stills} keyExtractor={(s) => s.thumb} showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list} snapToInterval={cardW + GAP} decelerationRate="fast" disableIntervalMomentum
        initialNumToRender={2} windowSize={3}
        renderItem={({ item, index }) => (
          <PressableScale haptic="tap" scale={TILE_PRESS_SCALE} onPress={() => setOpen(index)}
            accessibilityRole="imagebutton" accessibilityLabel={`Still ${index + 1} of ${stills.length}`}
            style={[styles.card, { width: cardW, height: cardH }]}>
            <Image cachePolicy={imageCache} source={item.thumb} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={item.thumb} />
          </PressableScale>
        )} />
      <StillViewer stills={stills} index={open} onClose={() => setOpen(null)} />
    </FadeInContent>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xl },
  list: { paddingHorizontal: space.xl, gap: GAP },
  skeletonRow: { flexDirection: 'row', overflow: 'hidden' },
  card: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
});
