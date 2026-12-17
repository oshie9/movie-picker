import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, space } from './tokens';

/** IMDb's yellow. */
const IMDB_YELLOW = '#F5C518';

/** The IMDb badge: the yellow rounded tag with black "IMDb", drawn natively so it is sharp at any size. */
export function ImdbBadge({ height = 18 }: { height?: number }) {
  return (
    <View style={[styles.imdb, { height, borderRadius: height * 0.22, paddingHorizontal: height * 0.28 }]}>
      <Text style={[styles.imdbText, { fontSize: height * 0.64 }]} allowFontScaling={false}>IMDb</Text>
    </View>
  );
}

/**
 * Rotten Tomatoes critics icon: a red tomato when the score is Fresh (60% and up), a green splat
 * when it is Rotten, as on Rotten Tomatoes itself.
 */
export function TomatoIcon({ fresh, size = 18 }: { fresh: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {fresh ? (
        <>
          <Circle cx={12} cy={13.6} r={8.6} fill="#FA320A" />
          <Path
            fill="#00912D"
            d="M12 4.6c-.9-1.6-2.6-2.4-4.3-2 .9.6 1.5 1.5 1.7 2.5-1.4-.5-3-.2-4 .9 1.6.3 3 .8 4.1 1.8L12 6.6l2.5 1.2c1.1-1 2.5-1.5 4.1-1.8-1-1.1-2.6-1.4-4-.9.2-1 .8-1.9 1.7-2.5-1.7-.4-3.4.4-4.3 2z"
          />
        </>
      ) : (
        <Path
          fill="#0AC855"
          d="M12 2.8c1.2 1.8 3 1 4.2 2.6 1.3 1.6 3.4 1.2 3.8 3.4.4 2-1.4 2.8-.8 4.8.7 2.1-.7 3.9-2.7 4.3-2 .4-2.6 2.4-4.5 2.4s-2.6-2-4.6-2.4c-2-.4-3.4-2.2-2.7-4.3.6-2-1.2-2.8-.8-4.8.4-2.2 2.5-1.8 3.8-3.4C9 3.8 10.8 4.6 12 2.8z"
        />
      )}
    </Svg>
  );
}

/** "93%" from OMDb's "93%". */
const percent = (v: string | null | undefined) => {
  const n = v ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * The ratings line under a film's title: IMDb badge + score, then RT Critics tomato + score.
 * Shows only what is known; renders nothing when neither is.
 */
export function RatingsRow({ imdb, rottenTomatoes, size = 'regular' }: {
  imdb: string | null | undefined;
  rottenTomatoes: string | null | undefined;
  size?: 'regular' | 'small';
}) {
  const rt = percent(rottenTomatoes);
  if (!imdb && rt == null) return null;
  const small = size === 'small';
  const icon = small ? 15 : 18;
  const textStyle = [styles.score, small && styles.scoreSmall];
  return (
    <View style={styles.row}>
      {imdb ? (
        <View style={styles.item} accessible accessibilityLabel={`IMDb ${imdb} out of 10`}>
          <ImdbBadge height={Math.round(icon * 0.78)} />
          <Text style={textStyle}>{imdb}</Text>
        </View>
      ) : null}
      {rt != null ? (
        <View style={styles.item} accessible accessibilityLabel={`Rotten Tomatoes critics ${rt}%, ${rt >= 60 ? 'fresh' : 'rotten'}`}>
          <TomatoIcon fresh={rt >= 60} size={icon + 1} />
          <Text style={textStyle}>{rt}%</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  imdb: { backgroundColor: IMDB_YELLOW, alignItems: 'center', justifyContent: 'center' },
  imdbText: { color: '#000', fontWeight: '900', letterSpacing: -0.4, includeFontPadding: false },
  score: { fontSize: 15, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  scoreSmall: { fontSize: 14 },
});
