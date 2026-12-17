import { StyleSheet, Text, View } from 'react-native';

import { IconButton, size, type } from '@/design';

import { SortMenu } from './sort-menu';

type Props = { genres: string[]; decades: number[]; onQuickLog: () => void };

export function MyMoviesHeader({ genres, decades, onQuickLog }: Props) {
  return (
    <View style={styles.row}>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
        Movies
      </Text>
      <IconButton icon="plus" onPress={onQuickLog} accessibilityLabel="Log a film" haptic="tap" size={BUTTON} />
      <SortMenu genres={genres} decades={decades} />
    </View>
  );
}

const BUTTON = size.iconButton + 4;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { ...type.largeTitle, flex: 1 },
});
