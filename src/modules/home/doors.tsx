import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, haptics, PressableScale, radius, SectionHeader, space, type } from '@/design';

import { COUNTRIES, DECADES, type Door } from './catalog';

/** Two strips of doors: travel through decades and countries. Each opens a full grid. */
export function Doors() {
  return (
    <View style={styles.wrap}>
      <SectionHeader title="Explore" eyebrow="BY DECADE AND COUNTRY" />
      <Strip doors={DECADES} wide={false} />
      <Strip doors={COUNTRIES} wide />
    </View>
  );
}

function Strip({ doors, wide }: { doors: Door[]; wide: boolean }) {
  const router = useRouter();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
      {doors.map((d) => (
        <PressableScale key={d.id} haptic={null} accessibilityRole="button" accessibilityLabel={`${d.title} ${d.subtitle}`}
          onPress={() => { haptics.select(); router.push({ pathname: '/home/[row]', params: { row: `door:${d.id}` } }); }}
          style={[styles.door, wide && styles.doorWide]}>
          <Text style={styles.title} numberOfLines={1}>{d.title}</Text>
          <Text style={type.caption} numberOfLines={1}>{d.subtitle}</Text>
        </PressableScale>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xxl },
  strip: { gap: space.sm, paddingHorizontal: space.xl, paddingBottom: space.sm },
  door: {
    width: 96, height: 64, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: space.md,
    justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  doorWide: { width: 132 },
  title: { ...type.headline, color: colors.text },
});
