import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Button, colors, easeOut, GlassSurface, space, type } from '@/design';

/** Solo, nothing kept: no drama, just a fresh deck one tap away. */
export function SoloEmpty({ onAgain, onSettings }: { onAgain: () => void; onSettings: () => void }) {
  const v = useSharedValue(0);
  useEffect(() => { v.set(withTiming(1, { duration: 520, easing: easeOut })); }, [v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 10 }] }));
  return (
    <View style={styles.center}>
      <Animated.View style={[styles.inner, style]}>
        <GlassSurface style={styles.icon}>
          <SymbolView name="moon.stars.fill" size={30} tintColor={colors.primaryFill} type="hierarchical" />
        </GlassSurface>
        <Text style={styles.title}>Nothing caught your eye</Text>
        <Text style={styles.lead}>That happens. A fresh deck might have tonight’s film in it.</Text>
        <Button title="Try a Fresh Deck" onPress={onAgain} style={{ alignSelf: 'stretch', marginTop: space.xxl }} />
        <Button title="Change Settings" variant="plain" onPress={onSettings} style={{ alignSelf: 'stretch' }} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xl, backgroundColor: colors.background },
  inner: { alignItems: 'center' },
  icon: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  title: { ...type.largeTitle, textAlign: 'center', marginTop: space.lg },
  lead: { ...type.body, color: colors.textSecondary, textAlign: 'center', marginTop: space.sm, lineHeight: 23 },
});
