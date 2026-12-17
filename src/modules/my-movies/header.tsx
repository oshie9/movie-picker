import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { colors, IconButton, PressableScale, size, type } from '@/design';
import { useAccount } from '@/lib/account';

import { SortMenu } from './sort-menu';

type Props = { genres: string[]; decades: number[]; onQuickLog: () => void };

export function MyMoviesHeader({ genres, decades, onQuickLog }: Props) {
  const { profile } = useAccount();
  const initial = profile?.name.trim().charAt(0).toUpperCase();

  return (
    <View style={styles.row}>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
        Movies
      </Text>
      <IconButton icon="plus" onPress={onQuickLog} accessibilityLabel="Log a film" haptic="tap" size={AVATAR} />
      <SortMenu genres={genres} decades={decades} />
      <PressableScale
        onPress={() => router.push('/settings')}
        style={styles.avatar}
        accessibilityRole="button"
        accessibilityLabel="Profile and settings"
        hitSlop={8}
      >
        {initial ? (
          <Text style={styles.initial}>{initial}</Text>
        ) : (
          <SymbolView name="person.fill" size={17} tintColor={colors.text} />
        )}
      </PressableScale>
    </View>
  );
}

const AVATAR = size.iconButton + 4;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { ...type.largeTitle, flex: 1 },
  avatar: {
    width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge, alignItems: 'center', justifyContent: 'center',
  },
  initial: { ...type.headline, color: colors.accent },
});
