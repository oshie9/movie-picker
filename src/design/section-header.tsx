import { Link, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { haptics } from './haptics';
import { colors, space } from './tokens';
import { type } from './type';

/**
 * Row heading, Apple TV style: optional eyebrow, bold title, amber "See All" on the right.
 * `subtitle` is an optional quiet line under the title. `accessory` sits just before See All (e.g. Home's small Party button).
 */
export function SectionHeader({ title, eyebrow, subtitle, seeAll, accessory }: {
  title: string; eyebrow?: string; subtitle?: string; seeAll?: Href; accessory?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={[type.eyebrow, { marginBottom: 2 }]}>{eyebrow}</Text> : null}
        <Text style={type.title3} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[type.footnote, { marginTop: 2 }]} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {accessory}
      {seeAll ? <Link href={seeAll} onPress={haptics.select} style={styles.seeAll}>See All</Link> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, paddingHorizontal: space.xl, marginBottom: space.md },
  seeAll: { ...type.subheadline, color: colors.accent, paddingBottom: 2 },
});
