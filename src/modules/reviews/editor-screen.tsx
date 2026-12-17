import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, haptics, IconButton, PressableScale, space, type } from '@/design';
import { starString, useLog } from '@/lib/store';

/** Full-screen review editor: a clean page to write on, with a spoiler switch above the keyboard. */
export function ReviewEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { get, setReview } = useLog();
  const entry = get(id);
  const existing = entry?.review ?? null;
  const [text, setText] = useState(existing?.text ?? '');
  const [spoiler, setSpoiler] = useState(existing?.spoiler ?? false);

  const trimmed = text.trim();
  const dirty = trimmed !== (existing?.text ?? '') || spoiler !== (existing?.spoiler ?? false);
  const canSave = dirty && (trimmed.length > 0 || !!existing);

  const close = () => router.back();
  const save = () => {
    if (!entry) return close();
    setReview(entry.imdbID, trimmed ? { text: trimmed, spoiler, updatedAt: new Date().toISOString() } : null);
    haptics.success();
    close();
  };
  const cancel = () => {
    if (!dirty) return close();
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep Writing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: close },
    ]);
  };
  const remove = () =>
    Alert.alert('Delete review?', 'This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { if (entry) setReview(entry.imdbID, null); haptics.warning(); close(); } },
    ]);

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <PressableScale onPress={cancel} hitSlop={12} accessibilityRole="button">
          <Text style={styles.cancel}>Cancel</Text>
        </PressableScale>
        <Text style={type.headline}>{existing ? 'Edit Review' : 'Review'}</Text>
        <PressableScale onPress={save} disabled={!canSave} haptic={null} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.save, !canSave && { opacity: 0.35 }]}>Save</Text>
        </PressableScale>
      </View>

      {entry ? (
        <View style={styles.film}>
          <View style={styles.poster}>
            {entry.poster ? <Image source={entry.poster} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={type.headline} numberOfLines={1}>{entry.title}</Text>
            <Text style={type.footnote}>
              {entry.year}{entry.rating ? <Text style={{ color: colors.accent }}>{'  '}{starString(entry.rating)}</Text> : null}
            </Text>
          </View>
        </View>
      ) : null}

      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="What did you think?"
        placeholderTextColor={colors.textTertiary}
        selectionColor={colors.accent}
        multiline
        autoFocus
        scrollEnabled
        textAlignVertical="top"
        style={styles.input}
        accessibilityLabel="Review"
      />

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
        <Text style={[type.body, { flex: 1 }]}>Contains Spoilers</Text>
        <Switch value={spoiler} onValueChange={(v) => { haptics.select(); setSpoiler(v); }}
          trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel="Contains spoilers" />
        {existing ? (
          <IconButton icon="trash" glass={false} size={36} tint={colors.danger} accessibilityLabel="Delete review"
            onPress={remove} haptic="press" />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl, height: 52 },
  cancel: { ...type.body, color: colors.text },
  save: { ...type.headline, color: colors.accent },
  film: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md },
  poster: { width: 40, height: 60, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  input: { flex: 1, ...type.body, fontSize: 19, lineHeight: 27, paddingHorizontal: space.xl, paddingTop: space.md, color: colors.text },
  footer: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator, backgroundColor: colors.background,
  },
});

