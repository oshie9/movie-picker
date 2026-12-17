import { StyleSheet, View } from 'react-native';

import { space } from '@/design';

import { GlassMoods } from '../../glass-moods';
import { useDiscover } from '../context';

/** The glass mood row (PR 85). Filters Made for You and More to Explore. Off by default. */
export function MoodsSection() {
  const { mood, setMood } = useDiscover();
  return <View style={styles.wrap}><GlassMoods value={mood} onChange={setMood} /></View>;
}

const styles = StyleSheet.create({ wrap: { marginTop: space.lg } });
