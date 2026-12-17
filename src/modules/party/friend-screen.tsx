import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Poster } from '@/modules/home/poster';
import { StretchyHeader, useStretchyScroll } from '@/components/stretchy-header';
import { colors, radius, space } from '@/design';
import { useAccount } from '@/lib/account';
import type { LogRow } from '@/lib/social-types';
import { starString } from '@/lib/store';
import { errorText, supabase } from '@/lib/supabase';

const FILTERS = ['Watched', 'Watchlist', 'Favorites'] as const;
type Filter = (typeof FILTERS)[number];

export function FriendScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { removeFriend } = useAccount();
  const [rows, setRows] = useState<LogRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('Watched');
  const { width } = useWindowDimensions();
  const cellWidth = Math.floor((width - space.xl * 2 - 20) / 3);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    supabase.from('log_entries').select('*').eq('user_id', id).order('updated_at', { ascending: false })
      .then(({ data, error: e }) => {
        if (cancelled) return;
        if (e) setError(errorText(e));
        else setRows((data ?? []) as LogRow[]);
      });
    return () => { cancelled = true; };
  }, [id]);

  const films = useMemo(
    () => (rows ?? []).filter((r) =>
      filter === 'Favorites' ? r.favorite : filter === 'Watched' ? r.status === 'watched' : r.status === 'watchlist'),
    [rows, filter],
  );

  const { scrollY, scrollProps } = useStretchyScroll();
  const watchedCount = (rows ?? []).filter((r) => r.status === 'watched').length;
  const art = [...(rows ?? [])]
    .filter((r) => r.status === 'watched' && r.backdrop)
    .sort((a, b) => Number(b.rating ?? 0) - Number(a.rating ?? 0) || Number(b.favorite) - Number(a.favorite))[0]?.backdrop ?? null;

  const confirmRemove = () =>
    Alert.alert(`Remove ${name ?? 'this friend'}?`, 'You will stop seeing each other’s films.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive',
        onPress: () => removeFriend(id).then(() => router.back()).catch((e) => Alert.alert('Could not remove', errorText(e))),
      },
    ]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: '', headerTransparent: true, headerStyle: { backgroundColor: 'transparent' } }} />
      {error ? <Text style={[styles.muted, { marginTop: 120 }]}>{error}</Text> : !rows ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 120 }} />
      ) : (
        <Animated.FlatList
          data={films}
          key="grid"
          numColumns={3}
          keyExtractor={(f) => f.imdb_id}
          columnWrapperStyle={{ gap: 10, paddingHorizontal: space.xl }}
          contentContainerStyle={{ paddingBottom: 48, gap: 14 }}
          {...scrollProps}
          ListHeaderComponent={
            <>
            <StretchyHeader scrollY={scrollY} height={300} image={art}>
              <View style={{ paddingHorizontal: space.xl }}>
                <Text style={styles.name} numberOfLines={1}>{name ?? 'Friend'}</Text>
                <Text style={styles.subtitle}>{watchedCount} {watchedCount === 1 ? 'film' : 'films'} watched</Text>
              </View>
            </StretchyHeader>
            <View style={styles.filters}>
              {FILTERS.map((f) => (
                <Pressable key={f} onPress={() => setFilter(f)} style={[styles.chip, filter === f && styles.chipOn]}
                  accessibilityRole="button" accessibilityState={{ selected: filter === f }}>
                  <Text style={[styles.chipText, filter === f && { color: colors.onAccent }]}>{f}</Text>
                </Pressable>
              ))}
            </View>
            </>
          }
          ListEmptyComponent={<Text style={styles.muted}>Nothing here yet.</Text>}
          ListFooterComponent={
            <Pressable onPress={confirmRemove} style={styles.remove} accessibilityRole="button">
              <Text style={styles.removeText}>Remove friend</Text>
            </Pressable>
          }
          renderItem={({ item }) => (
            <Poster
              imdbID={item.imdb_id}
              title={item.title}
              year={item.year ?? undefined}
              poster={item.poster}
              width={cellWidth}
              caption={item.status === 'watched' ? starString(item.rating == null ? null : Number(item.rating)) || 'Watched' : item.year ?? ''}
              captionColor={item.status === 'watched' ? undefined : colors.textSecondary}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  muted: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', marginTop: 40, paddingHorizontal: space.xl },
  name: { fontSize: 36, lineHeight: 42, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  subtitle: { fontSize: 15, color: '#D1D1D6', marginTop: 2 },
  filters: { flexDirection: 'row', gap: space.sm, marginTop: space.md, marginBottom: space.xs, paddingHorizontal: space.xl },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.accent },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  remove: { alignItems: 'center', marginTop: space.xxl },
  removeText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
});
