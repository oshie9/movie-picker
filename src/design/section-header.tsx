import { Link, type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { haptics } from './haptics';
import { colors, space } from './tokens';
import { type } from './type';

/** Row heading, Apple TV style: optional eyebrow, bold title, amber "See All" on the right. */
export function SectionHeader({ title, eyebrow, seeAll }: { title: string; eyebrow?: string; seeAll?: Href }) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={[type.eyebrow, { marginBottom: 2 }]}>{eyebrow}</Text> : null}
        <Text style={type.title3} numberOfLines={1}>{title}</Text>
      </View>
      {seeAll ? <Link href={seeAll} onPress={haptics.select} style={styles.seeAll}>See All</Link> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, paddingHorizontal: space.xl, marginBottom: space.md },
  seeAll: { ...type.subheadline, color: colors.accent, paddingBottom: 2 },
});
