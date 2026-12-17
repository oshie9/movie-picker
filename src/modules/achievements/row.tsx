import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { haptics, PressableScale, size, space, type } from '@/design';
import { useLog } from '@/lib/store';

import { filmsLoggedProgress, shownTiers } from './data';
import { setAchievements, useAchievements } from './store';
import { Trophy } from './trophy';

const openTier = (router: ReturnType<typeof useRouter>, tier: string, unlock = false) =>
  router.push({ pathname: '/profile/achievement', params: { tier, ...(unlock ? { unlock: '1' } : {}) } });

/** Profile's Achievements row: the Films Logged trophies, earned in full metal, the rest as silhouettes. */
export function AchievementsRow() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { entries } = useLog();
  const { seen } = useAchievements();
  const { count, earned } = filmsLoggedProgress(entries);
  const trophyW = (width - size.gutter * 2 - space.md * (shownTiers.length - 1)) / shownTiers.length;

  // First run: trophies you already have are filed away quietly. After that, a new one opens its
  // unlock reveal the next time you look at Profile.
  useFocusEffect(useCallback(() => {
    const ids = earned.map((t) => t.id);
    if (seen === null) { setAchievements({ seen: ids }); return; }
    const fresh = earned.filter((t) => !seen.includes(t.id)).at(-1);
    if (!fresh) return;
    setAchievements({ seen: [...new Set([...seen, ...ids])] });
    if (fresh.id === 'platinum') haptics.thud(); else haptics.commit();
    openTier(router, fresh.id, true);
  }, [earned, seen, router]));

  return (
    <View style={styles.row}>
      {shownTiers.map((tier) => {
        const has = count >= tier.goal;
        return (
          <PressableScale key={tier.id} onPress={() => openTier(router, tier.id)} style={styles.item}
            accessibilityRole="button" accessibilityLabel={`${tier.name} trophy, ${has ? 'earned' : 'locked'}`}>
            <Trophy tier={tier} width={trophyW} locked={!has} />
            <Text style={[type.footnote, styles.name, has && styles.earned]} numberOfLines={1}>{tier.name}</Text>
            <Text style={type.caption} numberOfLines={1}>{tier.goal.toLocaleString()} films</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, paddingHorizontal: size.gutter },
  item: { flex: 1, alignItems: 'center' },
  name: { marginTop: space.sm, fontWeight: '600' },
  earned: { color: '#FFFFFF' },
});
