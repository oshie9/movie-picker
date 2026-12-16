import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useAccount } from '@/lib/account';

import { SortMenu } from './sort-menu';

export function MyMoviesHeader() {
  const { profile } = useAccount();
  const initial = profile?.name.trim().charAt(0).toUpperCase();

  return (
    <View style={styles.row}>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
        My Movies
      </Text>
      <SortMenu />
      <Pressable
        onPress={() => router.push('/settings')}
        style={[styles.circle, styles.avatar]}
        accessibilityRole="button"
        accessibilityLabel="Profile and settings"
        hitSlop={6}
      >
        {initial ? (
          <Text style={styles.initial}>{initial}</Text>
        ) : (
          <SymbolView name="person.fill" size={18} tintColor={colors.text} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontSize: 34, fontWeight: '800', letterSpacing: -0.8, color: colors.text },
  circle: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  avatar: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  initial: { color: colors.text, fontSize: 17, fontWeight: '700' },
});
