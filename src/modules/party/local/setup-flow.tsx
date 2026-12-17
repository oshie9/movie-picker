import Slider from '@react-native-community/slider';
import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button, colors, GlassSurface, haptics, IconButton, PressableScale, radius, size, space, spring, timing, type,
} from '@/design';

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
  // Step-to-step slide and fade, on the UI thread with the shared page timing.
  const slide = useSharedValue(0);
  const direction = useRef(1);

  useEffect(() => {
    slide.set(direction.current);
    slide.set(withTiming(0, timing.page));
  }, [step, slide]);

  const go = (to: number) => {
    direction.current = to > step ? 1 : -1;
    haptics.select();
    setStep(to);
  };
  const next = () => {
    if (step + 1 < STEPS) go(step + 1);
    else { haptics.commit(); onStart(); }
  };
  const back = () => (step === 0 ? router.back() : go(step - 1));

  const pageStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(slide.value), [0, 1], [1, 0]),
    transform: [{ translateX: slide.value * 40 }],
  }));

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
        <IconButton icon={step === 0 ? 'xmark' : 'chevron.backward'} onPress={back} haptic={null}
          accessibilityLabel={step === 0 ? 'Close' : 'Back'} />
        <View style={styles.dots} accessibilityLabel={`Step ${step + 1} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => <Dot key={i} on={i === step} done={i < step} />)}
        </View>
        <View style={styles.topSpacer} />
      </View>

      <Animated.View style={[{ flex: 1 }, pageStyle]}>
        <ScrollView
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}>
          {page}
        </ScrollView>
      </Animated.View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Button title={primary} onPress={next} variant="primary" haptic={null} />
        <Pressable onPress={secondary?.onPress} disabled={!secondary} style={styles.secondary} accessibilityRole="button"
          accessibilityElementsHidden={!secondary}>
          <Text style={[styles.secondaryText, !secondary && { opacity: 0 }]}>{secondary?.title ?? ' '}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

/** A progress dot: the current step stretches into a warm-white capsule on a spring. */
function Dot({ on, done }: { on: boolean; done: boolean }) {
  const v = useSharedValue(on ? 1 : 0);
  useEffect(() => { v.set(withSpring(on ? 1 : 0, spring.snappy)); }, [on, v]);
  const style = useAnimatedStyle(() => ({
    width: interpolate(v.value, [0, 1], [7, 22]),
    opacity: interpolate(v.value, [0, 1], [done ? 0.7 : 0.35, 1]),
  }));
  return <Animated.View style={[styles.dot, style]} />;
}

/** A glass tile: one tappable choice. Selected tiles light up warm white with a check. */
function Tile({ on, onPress, title, detail, role = 'radio', children, style }: {
  on?: boolean; onPress?: () => void; title: string; detail?: string; role?: 'radio' | 'checkbox' | 'button';
  children?: ReactNode; style?: object;
}) {
  return (
    <PressableScale onPress={onPress} haptic={onPress ? 'select' : null} scale={0.97} disabled={!onPress && !children}
      accessibilityRole={role} accessibilityState={role === 'button' ? undefined : { checked: !!on, selected: !!on }}
      style={[styles.tile, on && styles.tileOn, style]}>
      {on ? null : <GlassSurface intensity={28} style={[StyleSheet.absoluteFill, styles.tileGlass]} />}
      <View style={{ flex: 1 }}>
        <Text style={[styles.tileTitle, on && { color: colors.onPrimary }]}>{title}</Text>
        {detail ? <Text style={[styles.tileDetail, on && { color: 'rgba(17,17,17,0.6)' }]}>{detail}</Text> : null}
      </View>
      {children ?? (on ? <SymbolView name="checkmark.circle.fill" size={22} tintColor={colors.onPrimary} /> : (
        <View style={styles.tileRing} />
      ))}
    </PressableScale>
  );
}

function Header({ symbol, title, subtitle }: { symbol: SFSymbol; title: string; subtitle: string }) {
  return (
    <View style={styles.header}>
      <GlassSurface style={styles.headerIcon}>
        <SymbolView name={symbol} size={30} tintColor={colors.primaryFill} type="hierarchical" />
      </GlassSurface>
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
      <GlassSurface intensity={28} style={styles.group}>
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
                <SymbolView name="minus.circle.fill" size={22} tintColor={colors.danger} />
              </Pressable>
            ) : null}
          </View>
        ))}
        {players.length < MAX_PLAYERS ? (
          <Pressable onPress={() => { haptics.select(); update({ players: [...players, ''] }); }} style={[styles.row, styles.rowBorder]}
            accessibilityRole="button">
            <SymbolView name="plus.circle.fill" size={22} tintColor={colors.primaryFill} />
            <Text style={styles.addText}>Add Person</Text>
          </Pressable>
        ) : null}
      </GlassSurface>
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
      <GlassSurface intensity={28} style={styles.countBox}>
        <Text style={styles.count}>{size}</Text>
        <Text style={styles.countLabel}>films</Text>
      </GlassSurface>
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
        minimumTrackTintColor={colors.primaryFill}
        maximumTrackTintColor={colors.fill}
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
      <View style={styles.grid}>
        {GENRES.map((g) => {
          const on = genres.includes(g.name);
          return (
            <PressableScale key={g.id} onPress={() => toggle(g.name)} haptic={null} scale={0.96}
              style={[styles.chip, on && styles.tileOn]}
              accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
              {on ? null : <GlassSurface intensity={28} style={[StyleSheet.absoluteFill, styles.chipGlass]} />}
              <Text style={[styles.chipText, on && { color: colors.onPrimary }]} numberOfLines={1}>{g.label}</Text>
              {on ? <SymbolView name="checkmark" size={13} weight="bold" tintColor={colors.onPrimary} /> : null}
            </PressableScale>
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
      <View style={styles.tiles}>
        {TIME_CHOICES.map((c) => (
          <Tile key={c.title} title={c.title} detail={c.detail} on={settings.maxMinutes === c.minutes}
            onPress={() => update({ maxMinutes: c.minutes })} />
        ))}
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
      <View style={styles.tiles}>
        {rows.map((r) => (
          <Tile key={r.key} title={r.title} detail={r.detail} role="button"
            onPress={() => update({ [r.key]: !settings[r.key] } as Partial<LocalSettings>)}>
            <Switch
              value={settings[r.key] as boolean}
              onValueChange={(v) => { haptics.select(); update({ [r.key]: v } as Partial<LocalSettings>); }}
              trackColor={{ true: colors.success }}
              accessibilityLabel={r.title}
            />
          </Tile>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg },
  topSpacer: { width: size.iconButton },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { height: 7, borderRadius: 3.5, backgroundColor: colors.primaryFill },
  page: { paddingHorizontal: size.gutter + 4, paddingTop: space.xxl, paddingBottom: space.xl },
  header: { alignItems: 'center', gap: space.md, marginBottom: space.xxl },
  headerIcon: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  title: { ...type.largeTitle, textAlign: 'center', marginTop: space.sm },
  subtitle: { ...type.body, color: colors.textSecondary, lineHeight: 23, textAlign: 'center' },
  group: { borderRadius: radius.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: size.row + 4 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  input: { flex: 1, height: size.row + 4, ...type.body },
  addText: { ...type.body, color: colors.primaryFill },
  footnote: { ...type.footnote, textAlign: 'center', marginTop: space.md },
  countBox: { alignSelf: 'center', alignItems: 'center', borderRadius: radius.lg, paddingHorizontal: space.xxl, paddingVertical: space.lg },
  count: { ...type.number },
  countLabel: { ...type.body, color: colors.textSecondary, marginTop: -4 },
  scale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  scaleText: { ...type.footnote, color: colors.textTertiary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    flexBasis: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.lg, height: 54, borderRadius: radius.md, overflow: 'hidden',
  },
  chipGlass: { borderRadius: radius.md },
  chipText: { ...type.headline, flexShrink: 1 },
  tiles: { gap: 10 },
  tile: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14,
    minHeight: 64, borderRadius: radius.lg, overflow: 'hidden',
  },
  tileGlass: { borderRadius: radius.lg },
  tileOn: { backgroundColor: colors.primaryFill },
  tileTitle: { ...type.headline },
  tileDetail: { ...type.footnote, marginTop: 2 },
  tileRing: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.quaternary },
  footer: { paddingHorizontal: size.gutter + 4, paddingTop: space.md, gap: 2 },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...type.body, color: colors.textSecondary },
});
