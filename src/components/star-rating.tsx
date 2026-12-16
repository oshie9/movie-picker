import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';

type Props = {
  value: number | null;
  onChange: (value: number) => void;
  size?: number;
};

/** Five stars; tap the left half of a star for a half rating. */
export function StarRating({ value, onChange, size = 44 }: Props) {
  const v = value ?? 0;
  return (
    <View style={styles.row} accessibilityRole="adjustable" accessibilityLabel="Your rating"
      accessibilityValue={{ text: v ? `${v} out of 5 stars` : 'Not rated' }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = v >= n ? 1 : v >= n - 0.5 ? 0.5 : 0;
        return (
          <View key={n} style={{ width: size, height: size }}>
            <Text style={[styles.star, { fontSize: size, lineHeight: size, color: colors.surfaceRaised }]}>★</Text>
            {fill > 0 && (
              <View style={[StyleSheet.absoluteFill, { width: size * fill, overflow: 'hidden' }]}>
                <Text style={[styles.star, { fontSize: size, lineHeight: size, width: size, color: colors.accent }]}>★</Text>
              </View>
            )}
            <View style={[StyleSheet.absoluteFill, styles.hits]}>
              <Pressable style={styles.hit} onPress={() => onChange(n - 0.5)}
                accessibilityLabel={`Rate ${n - 0.5} stars`} hitSlop={4} />
              <Pressable style={styles.hit} onPress={() => onChange(n)}
                accessibilityLabel={`Rate ${n} stars`} hitSlop={4} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  star: { textAlign: 'center' },
  hits: { flexDirection: 'row' },
  hit: { flex: 1 },
});
