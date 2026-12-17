import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { colors, IconButton, PressableScale, spring, timing, type } from '@/design';

import type { Trailer } from '@/modules/film-core';

/** YouTube asks embeds for a referrer; a fixed https origin keeps the player from refusing to load. */
const ORIGIN = 'https://moviepicker.app';

const html = (key: string) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style>
</head><body><iframe src="https://www.youtube-nocookie.com/embed/${key}?autoplay=1&playsinline=1&rel=0&modestbranding=1&origin=${encodeURIComponent(ORIGIN)}"
allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;

/** Full-screen trailer: the video zooms up out of the dark like Apple TV's preview. */
export function TrailerPlayer({ trailer, onClose }: { trailer: Trailer | null; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const zoom = useSharedValue(0.88);
  const fade = useSharedValue(0);

  useEffect(() => {
    if (!trailer) return;
    zoom.set(0.88);
    fade.set(0);
    zoom.set(withSpring(1, spring.gentle));
    fade.set(withTiming(1, timing.page));
  }, [trailer, zoom, fade]);

  const videoStyle = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ scale: zoom.value }] }));

  return (
    <Modal visible={!!trailer} animationType="fade" presentationStyle="overFullScreen" transparent statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <View style={styles.room}>
        {trailer ? (
          <Animated.View style={[{ width, height: (width * 9) / 16 }, videoStyle]}>
            <WebView source={{ html: html(trailer.key), baseUrl: ORIGIN }} style={styles.web}
              allowsInlineMediaPlayback allowsFullscreenVideo mediaPlaybackRequiresUserAction={false}
              allowsPictureInPictureMediaPlayback scrollEnabled={false} bounces={false} />
          </Animated.View>
        ) : null}
        <View style={[styles.close, { top: insets.top + 8 }]}>
          <IconButton icon="xmark" onPress={onClose} accessibilityLabel="Close trailer" />
        </View>
        {trailer ? (
          <PressableScale style={[styles.youtube, { bottom: insets.bottom + 24 }]} haptic="tap" hitSlop={10}
            accessibilityRole="link" accessibilityLabel="Open trailer in YouTube"
            onPress={() => WebBrowser.openBrowserAsync(`https://www.youtube.com/watch?v=${trailer.key}`)}>
            <Text style={[type.footnote, { color: colors.textSecondary }]} numberOfLines={1}>{trailer.name} · Open in YouTube</Text>
          </PressableScale>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  web: { flex: 1, backgroundColor: '#000' },
  close: { position: 'absolute', right: 16 },
  youtube: { position: 'absolute', paddingHorizontal: 24, maxWidth: '90%' },
});
