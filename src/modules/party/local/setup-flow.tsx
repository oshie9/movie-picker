import Slider from '@react-native-community/slider';
import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated, Easing, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space, haptics } from '@/design';

import { GENRES } from './deck';
import type { LocalSettings } from './settings';

const MAX_PLAYERS = 8;
type StepName = 'names' | 'count' | 'genres' | 'time' | 'options';
const ALL_STEPS: StepName[] = ['names', 'count', 'genres', 'time', 'options'];
/** With a ready-made deck the films are already chosen: just who's watching and the last options. */
const PRESET_STEPS: StepName[] = ['names', 'options'];

type Props = {
  settings: LocalSettings;
  update: (patch: Partial<LocalSettings>) => void;
  onStart: () => void;
  /** A ready-made deck from another page (e.g. a Home row): its title and how many films. */
  preset?: { title: string; count: number } | null;
};

/**
 * Pass-the-phone setup, one question per screen like setting up a new iPhone:
 * who's watching, how many films, genres, how much time you have, then a few last options.
 */
export function SetupFlow({ settings, update, onStart, preset }: Props) {
  const steps = preset ? PRESET_STEPS : ALL_STEPS;
  const STEPS = steps.length;
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [slide] = useState(() => new Animated.Value(0));
  const direction = useRef(1);

  useEffect(() => {
    slide.setValue(direction.current * 40);
    Animated.timing(slide, { toValue: 0, duration: 320, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [step, slide]);

  const go = (to: number) => {
    direction.current = to > step ? 1 : -1;
    haptics.select();
    setStep(to);
  };
  const next = () => (step + 1 < STEPS ? go(step + 1) : onStart());
  const back = () => (step === 0 ? router.back() : go(step - 1));

  const opacity = slide.interpolate({ inputRange: [-40, 0, 40], outputRange: [0, 1, 0] });

  let page: ReactNode;
  let primary = 'Continue';
  let secondary: { title: string; onPress: () => void } | null = null;
  const name = steps[step];
  if (name === 'names') {
    page = <NamesStep settings={settings} update={update} preset={preset} />;
    // Two taps to a party: same people and choices as last time, straight to swiping.
    if (!preset && settings.players.some((p) => p.trim())) {
      secondary = { title: 'Start with Last Time’s Settings', onPress: () => { haptics.commit(); onStart(); } };
    }
  }
  else if (name === 'count') page = <CountStep settings={settings} update={update} />;
  else if (name === 'genres') {
    page = <GenresStep settings={settings} update={update} />;
    if (!settings.genres.length) primary = 'Show Me Everything';
    else secondary = { title: 'Clear Selection', onPress: () => update({ genres: [] }) };
  } else if (name === 'time') {
    page = <TimeStep settings={settings} update={update} />;
  } else {
    page = <OptionsStep settings={settings} update={update} preset={!!preset} />;
    primary = 'Start Swiping';
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View style={[styles.topBar, { paddingTop: insets.top + 4 }]}>
        <Pressable onPress={back} hitSlop={12} style={styles.topButton} accessibilityRole="button"
          accessibilityLabel={step === 0 ? 'Close' : 'Back'}>
          <SymbolView name={step === 0 ? 'xmark' : 'chevron.backward'} size={18} weight="semibold" tintColor={colors.text} />
        </Pressable>
        <View style={styles.dots} accessibilityLabel={`Step ${step + 1} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={[styles.dot, i === step && styles.dotOn]} />
          ))}
        </View>
        <View style={styles.topButton} />
      </View>

      <Animated.View style={{ flex: 1, opacity, transform: [{ translateX: slide }] }}>
        <ScrollView
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}>
          {page}
        </ScrollView>
      </Animated.View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Pressable onPress={next} style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}
          accessibilityRole="button">
          <Text style={styles.primaryText}>{primary}</Text>
        </Pressable>
        <Pressable onPress={secondary?.onPress} disabled={!secondary} style={styles.secondary} accessibilityRole="button"
          accessibilityElementsHidden={!secondary}>
          <Text style={[styles.secondaryText, !secondary && { opacity: 0 }]}>{secondary?.title ?? ' '}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Header({ symbol, title, subtitle }: { symbol: SFSymbol; title: string; subtitle: string }) {
  return (
    <View style={styles.header}>
      <SymbolView name={symbol} size={52} tintColor={colors.accent} type="hierarchical" />
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

type StepProps = { settings: LocalSettings; update: (patch: Partial<LocalSettings>) => void };

function NamesStep({ settings, update, preset }: StepProps & { preset?: Props['preset'] }) {
  const { players } = settings;
  const setPlayer = (i: number, name: string) => update({ players: players.map((p, j) => (j === i ? name : p)) });
  return (
    <>
      <Header
        symbol="person.2.fill"
        title="Who’s watching?"
        subtitle={
          preset
            ? `${preset.title} · ${preset.count} films. Add everyone who’s choosing, then take turns on this iPhone.`
            : 'Add everyone who’s choosing tonight. You’ll take turns on this iPhone.'
        }
      />
      <View style={styles.group}>
        {players.map((p, i) => (
          <View key={i} style={[styles.row, i > 0 && styles.rowBorder]}>
            <TextInput
              value={p}
              onChangeText={(t) => setPlayer(i, t)}
              placeholder={`Person ${i + 1}`}
              placeholderTextColor={colors.textTertiary}
              style={styles.input}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={20}
              returnKeyType="done"
              accessibilityLabel={`Person ${i + 1} name`}
            />
            {players.length > 2 ? (
              <Pressable onPress={() => update({ players: players.filter((_, j) => j !== i) })} hitSlop={10}
                accessibilityRole="button" accessibilityLabel={`Remove person ${i + 1}`}>
                <SymbolView name="minus.circle.fill" size={22} tintColor="#FF453A" />
              </Pressable>
            ) : null}
          </View>
        ))}
        {players.length < MAX_PLAYERS ? (
          <Pressable onPress={() => update({ players: [...players, ''] })} style={[styles.row, styles.rowBorder]}
            accessibilityRole="button">
            <SymbolView name="plus.circle.fill" size={22} tintColor={colors.accent} />
            <Text style={styles.addText}>Add Person</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.footnote}>Names are optional.</Text>
    </>
  );
}

function CountStep({ settings, update }: StepProps) {
  const { size } = settings;
  const minutes = Math.max(1, Math.round((size * 4) / 60));
  return (
    <>
      <Header symbol="film.stack.fill" title="How many films?" subtitle="Everyone swipes through the same set." />
      <View style={styles.countBox}>
        <Text style={styles.count}>{size}</Text>
        <Text style={styles.countLabel}>films</Text>
      </View>
      <Slider
        value={size}
        minimumValue={10}
        maximumValue={50}
        step={5}
        onValueChange={(v) => {
          const n = Math.round(v);
          if (n !== size) {
            haptics.select();
            update({ size: n });
          }
        }}
        minimumTrackTintColor={colors.accent}
        maximumTrackTintColor={colors.surfaceRaised}
        style={{ marginTop: space.lg }}
        accessibilityLabel="Number of films"
      />
      <View style={styles.scale}>
        <Text style={styles.scaleText}>10</Text>
        <Text style={styles.scaleText}>50</Text>
      </View>
      <Text style={styles.footnote}>About {minutes} {minutes === 1 ? 'minute' : 'minutes'} each.</Text>
    </>
  );
}

function GenresStep({ settings, update }: StepProps) {
  const { genres } = settings;
  const toggle = (name: string) => {
    haptics.select();
    update({ genres: genres.includes(name) ? genres.filter((g) => g !== name) : [...genres, name] });
  };
  return (
    <>
      <Header
        symbol="theatermasks.fill"
        title="What are you in the mood for?"
        subtitle="Choose as many as you like, or skip to see a bit of everything."
      />
      <View style={styles.chips}>
        {GENRES.map((g) => {
          const on = genres.includes(g.name);
          return (
            <Pressable key={g.id} onPress={() => toggle(g.name)} style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
              {on ? <SymbolView name="checkmark" size={12} weight="bold" tintColor={colors.onAccent} /> : null}
              <Text style={[styles.chipText, on && { color: colors.onAccent }]}>{g.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const TIME_CHOICES: { minutes: number | null; title: string; detail: string }[] = [
  { minutes: null, title: 'Any Length', detail: 'Short films to epics.' },
  { minutes: 150, title: 'Up to 2½ Hours', detail: 'Most films fit.' },
  { minutes: 120, title: 'Up to 2 Hours', detail: 'A comfortable evening.' },
  { minutes: 100, title: 'Up to 1 Hour 40 Minutes', detail: 'Done before it gets late.' },
];

function TimeStep({ settings, update }: StepProps) {
  return (
    <>
      <Header symbol="clock.fill" title="How much time do you have?" subtitle="Longer films will be left out." />
      <View style={styles.group}>
        {TIME_CHOICES.map((c, i) => {
          const on = settings.maxMinutes === c.minutes;
          return (
            <Pressable key={c.title} onPress={() => { haptics.select(); update({ maxMinutes: c.minutes }); }}
              style={[styles.row, styles.optionRow, i > 0 && styles.rowBorder]}
              accessibilityRole="radio" accessibilityState={{ selected: on }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.optionTitle}>{c.title}</Text>
                <Text style={styles.optionDetail}>{c.detail}</Text>
              </View>
              {on ? <SymbolView name="checkmark" size={17} weight="semibold" tintColor={colors.accent} /> : null}
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

function OptionsStep({ settings, update, preset }: StepProps & { preset?: boolean }) {
  const all: { key: keyof LocalSettings; title: string; detail: string }[] = [
    { key: 'wildcard', title: 'Add a Wildcard', detail: 'One hidden gem you might not pick yourselves.' },
    { key: 'includeRewatches', title: 'Include Rewatches', detail: 'Films you’ve already seen can appear.' },
    { key: 'loveSwipe', title: 'Double-Tap to Love', detail: 'Mark the films you’d really love to see. They rank higher.' },
    { key: 'shuffleEach', title: 'Shuffle for Each Person', detail: 'Everyone sees the films in a different order.' },
  ];
  // A ready-made deck is already chosen, so the deck-building options don't apply.
  const rows = preset ? all.filter((r) => r.key !== 'wildcard' && r.key !== 'includeRewatches') : all;
  return (
    <>
      <Header symbol="slider.horizontal.3" title="A few last things" subtitle="You can change these next time too." />
      <View style={styles.group}>
        {rows.map((r, i) => (
          <View key={r.key} style={[styles.row, styles.optionRow, i > 0 && styles.rowBorder]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.optionTitle}>{r.title}</Text>
              <Text style={styles.optionDetail}>{r.detail}</Text>
            </View>
            <Switch
              value={settings[r.key] as boolean}
              onValueChange={(v) => update({ [r.key]: v } as Partial<LocalSettings>)}
              trackColor={{ true: colors.success }}
              accessibilityLabel={r.title}
            />
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg },
  topButton: {
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(118,118,128,0.24)',
  },
  dots: { flexDirection: 'row', gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: 'rgba(235,235,245,0.3)' },
  dotOn: { backgroundColor: colors.text, width: 18 },
  page: { paddingHorizontal: space.xl + 4, paddingTop: space.xxl, paddingBottom: space.xl },
  header: { alignItems: 'center', gap: space.md, marginBottom: space.xxl },
  title: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.4, color: colors.text, textAlign: 'center', marginTop: space.sm },
  subtitle: { fontSize: 17, lineHeight: 23, color: colors.textSecondary, textAlign: 'center' },
  group: { backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 50 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(84,84,88,0.65)' },
  input: { flex: 1, height: 50, fontSize: 17, color: colors.text },
  addText: { fontSize: 17, color: colors.accent },
  footnote: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: space.md },
  countBox: { alignItems: 'center' },
  count: { fontSize: 76, lineHeight: 82, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  countLabel: { fontSize: 17, color: colors.textSecondary, marginTop: -4 },
  scale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  scaleText: { fontSize: 13, color: colors.textTertiary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 40,
    borderRadius: radius.pill, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.accent },
  chipText: { fontSize: 16, fontWeight: '500', color: colors.text },
  optionRow: { paddingVertical: 12 },
  optionTitle: { fontSize: 17, color: colors.text },
  optionDetail: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 2 },
  footer: { paddingHorizontal: space.xl + 4, paddingTop: space.md, gap: 2 },
  primary: { height: 52, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 17, fontWeight: '600', color: colors.onAccent },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 17, color: colors.accent },
});
