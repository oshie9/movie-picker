import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { colors, PressableScale, radius, timing, type } from '@/design';

type Props = {
  text: string;
  spoiler: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
};

/**
 * Review text. When it has spoilers it shows blurred (soft glow, no readable letters) with a
 * "Spoilers · Tap to Reveal" pill; one tap fades the words in.
 */
export function SpoilerText({ text, spoiler, style, numberOfLines }: Props) {
  const [revealed, setRevealed] = useState(false);
  if (!spoiler || revealed) {
    return (
      <Animated.View entering={spoiler ? FadeIn.duration(timing.quick.duration) : undefined}>
        <Text style={style} numberOfLines={numberOfLines}>{text}</Text>
      </Animated.View>
    );
  }
  return (
    <PressableScale haptic="select" onPress={() => setRevealed(true)} accessibilityRole="button"
      accessibilityLabel="Review contains spoilers. Tap to reveal.">
      <Animated.View exiting={FadeOut.duration(timing.quick.duration)}>
        <Text style={[style, styles.blurred]} numberOfLines={numberOfLines ?? 3} accessibilityElementsHidden>{text}</Text>
        <View style={styles.overlay} pointerEvents="none">
          <View style={styles.pill}><Text style={styles.pillText}>Spoilers · Tap to Reveal</Text></View>
        </View>
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // iOS draws the shadow even when the glyphs are transparent: a cheap, smooth text blur.
  blurred: { color: 'transparent', textShadowColor: 'rgba(235,235,245,0.55)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  pill: { backgroundColor: colors.surfaceRaised, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  pillText: { ...type.caption, color: colors.text },
});
