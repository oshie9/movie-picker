import { StyleSheet, Text, View } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, GlassSurface, radius, shadow, space, spring, type } from '@/design';

type Props = { count: number; onCancel: () => void; onAdd: () => void };

/** Floating glass bar while selecting posters: Cancel, how many, Add to List. */
export function SelectionBar({ count, onCancel, onAdd }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View
      entering={SlideInDown.springify().damping(spring.snappy.damping).stiffness(spring.snappy.stiffness)}
      exiting={SlideOutDown.duration(200)}
      style={[styles.wrap, { bottom: insets.bottom + 64 }, shadow.card]}
    >
      <GlassSurface style={styles.bar} intensity={60}>
        <Button title="Cancel" variant="plain" onPress={onCancel} haptic="select" style={styles.cancel} />
        <View style={styles.mid}>
          <Text style={type.headline}>{count === 0 ? 'Select Films' : `${count} Selected`}</Text>
        </View>
        <Button title="Add to List" icon="text.badge.plus" variant="primary" disabled={count === 0} onPress={onAdd} style={styles.add} />
      </GlassSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, padding: 6, gap: 4 },
  cancel: { height: 44 },
  mid: { flex: 1, alignItems: 'center' },
  add: { height: 44, paddingHorizontal: 16 },
});
