import { Image } from 'expo-image';
import { useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics, IconButton, spring, type, imageCache } from '@/design';
import type { Still } from '@/modules/film-core';

/** Full-screen stills, swipe sideways to browse and pull down to close (like Photos). */
export function StillViewer({ stills, index, onClose }: { stills: Still[]; index: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const drag = useSharedValue(0);

  const close = () => { haptics.tap(); onClose(); };
  const pan = usePanGesture({
    activeOffsetY: [-12, 12],
    failOffsetX: [-14, 14],
    onUpdate: (e) => { 'worklet'; drag.set(e.translationY); },
    onDeactivate: (e) => {
      'worklet';
      if (Math.abs(e.translationY) > 120 || Math.abs(e.velocityY) > 900) {
        drag.set(withTiming(Math.sign(e.translationY || 1) * height, { duration: 180 }, () => scheduleOnRN(close)));
      } else {
        drag.set(withSpring(0, spring.snappy));
      }
    },
  });

  const photo = useAnimatedStyle(() => ({
    transform: [{ translateY: drag.value }, { scale: interpolate(Math.abs(drag.value), [0, 400], [1, 0.86], 'clamp') }],
  }));
  const backdrop = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(drag.value), [0, 300], [1, 0.2], 'clamp') }));

  return (
    <Modal visible={index !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}
      onShow={() => { drag.set(0); setPage(index ?? 0); }}>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.black, backdrop]} />
        <GestureDetector gesture={pan}>
          <Animated.View style={[styles.root, photo]}>
            {index !== null ? (
              <FlatList horizontal pagingEnabled data={stills} keyExtractor={(s) => s.full} initialScrollIndex={index}
                getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
                showsHorizontalScrollIndicator={false} windowSize={3} initialNumToRender={1}
                onMomentumScrollEnd={(e) => {
                  const p = Math.round(e.nativeEvent.contentOffset.x / width);
                  if (p !== page) { setPage(p); haptics.select(); }
                }}
                renderItem={({ item }) => (
                  <View style={{ width, height, justifyContent: 'center' }}>
                    <Image cachePolicy={imageCache} source={item.full} placeholder={item.thumb} style={{ width, height: width / item.aspect }} contentFit="contain" transition={150} />
                  </View>
                )} />
            ) : null}
          </Animated.View>
        </GestureDetector>
        <Animated.View style={[styles.top, { top: insets.top + 8 }, backdrop]} pointerEvents="box-none">
          <Text style={[type.footnote, styles.count]}>{page + 1} of {stills.length}</Text>
          <IconButton icon="xmark" onPress={onClose} accessibilityLabel="Close stills" />
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  black: { backgroundColor: '#000' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontWeight: '600', fontVariant: ['tabular-nums'] },
});
