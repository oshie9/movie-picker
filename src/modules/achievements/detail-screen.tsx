import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, haptics, shadow, size, space, type } from '@/design';
import { useLog } from '@/lib/store';

import { FILMS_LOGGED, shownTiers } from './data';
import { useAchievements } from './store';
import { Trophy } from './trophy';

const RING = 112;
const STROKE = 8;

/** One trophy up close: the reveal, its tier, your progress ring and what it takes. */
export function AchievementScreen() {
  const params = useLocalSearchParams<{ tier?: string; unlock?: string }>();
  const tier = shownTiers.find((t) => t.id === params.tier) ?? shownTiers[0];
  const { entries } = useLog();
  const { animate } = useAchievements();
  const count = FILMS_LOGGED.count(entries);
  const has = count >= tier.goal;
  const next = shownTiers.find((t) => count < t.goal);
  // Locked: progress toward this tier. Earned: progress toward the next one (full at the top).
  const target = has ? next : tier;
  const progress = target ? Math.min(1, count / target.goal) : 1;
  const fresh = params.unlock === '1';

  useEffect(() => { if (fresh) haptics.success(); }, [fresh]);

  const r = (RING - STROKE) / 2;
  const c = 2 * Math.PI * r;

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <View style={styles.stage}>
          {has ? <View style={[styles.glow, shadow.glow(tier.glow, 0.7), { backgroundColor: `${tier.glow}22` }]} /> : null}
          <Trophy tier={tier} width={210} locked={!has} unlock={has} animate={animate} />
        </View>
        <Text style={type.eyebrow}>{fresh ? 'UNLOCKED' : FILMS_LOGGED.title.toUpperCase()}</Text>
        <Text style={[type.largeTitle, styles.center]}>{tier.name}</Text>
        <Text style={[type.callout, styles.desc]}>{FILMS_LOGGED.describe(tier.goal)}</Text>

        <View style={styles.ring}>
          <Svg width={RING} height={RING}>
            <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.fill} strokeWidth={STROKE} fill="none" />
            <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={has && !next ? tier.glow : colors.accent} strokeWidth={STROKE} fill="none"
              strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - progress)}
              transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
          </Svg>
          <View style={[StyleSheet.absoluteFill, styles.ringText]}>
            <Text style={[type.title2, { fontFamily: 'ui-rounded' }]}>{count.toLocaleString()}</Text>
            <Text style={type.caption}>{target ? `of ${target.goal.toLocaleString()}` : 'films'}</Text>
          </View>
        </View>
        <Text style={[type.subheadline, styles.center]}>
          {!has ? `${(tier.goal - count).toLocaleString()} more films to earn ${tier.name}.`
            : next ? `Earned. ${(next.goal - count).toLocaleString()} more films to ${next.name}.` : 'Earned. The top of the line, for now.'}
        </Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { alignItems: 'center', paddingHorizontal: size.gutter, paddingBottom: 48, gap: space.sm },
  stage: { marginTop: space.lg, marginBottom: space.xl, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 170, height: 170, borderRadius: 85 },
  center: { textAlign: 'center' },
  desc: { textAlign: 'center', color: colors.textSecondary, marginTop: space.xs },
  ring: { width: RING, height: RING, marginTop: space.xxl, marginBottom: space.md },
  ringText: { alignItems: 'center', justifyContent: 'center' },
});
