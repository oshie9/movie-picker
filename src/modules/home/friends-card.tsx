import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '@/design';

/** Placeholder for Friends' Activity until friends' watching and ratings can be shown here. */
export function FriendsActivityCard() {
  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Friends’ Activity</Text>
      <View style={styles.card}>
        <View style={styles.icon}><SymbolView name="person.2.fill" size={22} tintColor={colors.accent} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.headline}>See what your friends are watching</Text>
          <Text style={type.footnote}>Their latest films and ratings will show up here.</Text>
        </View>
        <View style={styles.tag}><Text style={styles.tagText}>SOON</Text></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.xxl, paddingHorizontal: space.xl },
  heading: { ...type.title3, marginBottom: space.md },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.fill },
  tagText: { ...type.eyebrow, fontSize: 10, color: colors.accent },
});
