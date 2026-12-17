import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { colors, haptics, ListGroup, ListRow, PressableScale, radius, space, type } from '@/design';

import { ListCoverArt, sized } from './cover';
import { createList, deleteList, updateList, type FilmInput, type FilmList, type ListCover } from './store';

const EMOJI = ['🎬', '🍿', '❤️', '😂', '😱', '👻', '🎃', '🎄', '🌙', '🌧️', '🔥', '🏆', '🚀', '🤠', '🕵️', '🧸', '💔', '🌍', '🎞️', '✨'];

type Props = {
  visible: boolean;
  /** Called with the new list's id after Create, or nothing on Cancel. */
  onClose: (createdId?: string) => void;
  /** Edit this list instead of making a new one. */
  list?: FilmList;
  /** Films the new list starts with (from Add to List). */
  films?: FilmInput[];
};

/** The New List / Edit List sheet: name, emoji, description, ranked, and (when editing) the cover. */
export function ListEditor({ visible, onClose, list, films }: Props) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => onClose()}>
      {visible ? <Editor list={list} films={films} onClose={onClose} /> : null}
    </Modal>
  );
}

function Editor({ list, films = [], onClose }: Omit<Props, 'visible'>) {
  const [name, setName] = useState(list?.name ?? '');
  const [emoji, setEmoji] = useState<string | null>(list?.emoji ?? null);
  const [description, setDescription] = useState(list?.description ?? '');
  const [ranked, setRanked] = useState(list?.ranked ?? false);
  const [cover, setCover] = useState<ListCover>(list?.cover ?? { kind: 'auto' });
  const ok = name.trim().length > 0;

  const preview = useMemo<FilmList>(() => {
    const t = new Date().toISOString();
    const base = list ?? { id: 'new', films: films.map((f) => ({ ...f, key: f.key ?? f.imdbID ?? `tmdb:${f.tmdbId}`, addedAt: t })), createdAt: t, updatedAt: t };
    return { ...base, name, emoji, description, ranked, cover } as FilmList;
  }, [list, films, name, emoji, description, ranked, cover]);

  const save = () => {
    if (!ok) return;
    haptics.success();
    const fields = { name: name.trim(), emoji, description: description.trim(), ranked };
    if (list) {
      updateList(list.id, { ...fields, cover });
      onClose();
    } else {
      onClose(createList(fields, films));
    }
  };

  const confirmDelete = () => {
    if (!list) return;
    haptics.warning();
    Alert.alert(`Delete “${list.name}”?`, 'The films stay in your Movies. Only the list is removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete List', style: 'destructive', onPress: () => { deleteList(list.id); onClose(); } },
    ]);
  };

  const withArt = list?.films.filter((f) => f.poster) ?? [];
  const withBackdrop = list?.films.filter((f) => f.backdrop) ?? [];

  return (
    <View style={styles.sheet}>
      <View style={styles.bar}>
        <Pressable onPress={() => onClose()} hitSlop={12} accessibilityRole="button"><Text style={styles.cancel}>Cancel</Text></Pressable>
        <Text style={type.headline}>{list ? 'Edit List' : 'New List'}</Text>
        <Pressable onPress={save} disabled={!ok} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.done, !ok && styles.off]}>{list ? 'Done' : 'Create'}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.preview}><ListCoverArt list={preview} width={112} /></View>

        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="List Name"
          placeholderTextColor={colors.textTertiary}
          autoFocus={!list}
          returnKeyType="done"
          onSubmitEditing={save}
          maxLength={60}
          style={styles.name}
          selectionColor={colors.accent}
          accessibilityLabel="List name"
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.emojiRow} keyboardShouldPersistTaps="handled">
          <EmojiChip on={emoji == null} onPress={() => setEmoji(null)} label="No emoji">
            <SymbolView name="circle.slash" size={18} tintColor={colors.textSecondary} />
          </EmojiChip>
          {EMOJI.map((e) => (
            <EmojiChip key={e} on={emoji === e} onPress={() => setEmoji(e)} label={e}>
              <Text style={styles.emoji}>{e}</Text>
            </EmojiChip>
          ))}
        </ScrollView>

        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Description (optional)"
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={240}
          style={styles.description}
          selectionColor={colors.accent}
          accessibilityLabel="Description"
        />

        <ListGroup footer="Numbers the films 1, 2, 3 in the order you drag them.">
          <ListRow
            title="Ranked"
            trailing={<Switch value={ranked} onValueChange={(v) => { haptics.select(); setRanked(v); }} trackColor={{ true: colors.accent, false: colors.fill }} />}
          />
        </ListGroup>

        {withArt.length ? (
          <View style={styles.coverBlock}>
            <Text style={[type.footnote, styles.coverHeader]}>COVER</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.coverRow}>
              <CoverChoice on={cover.kind === 'auto'} onPress={() => setCover({ kind: 'auto' })} label="Automatic">
                <ListCoverArt list={{ ...preview, cover: { kind: 'auto' } }} width={64} stacked={false} />
              </CoverChoice>
              {withArt.map((f) => (
                <CoverChoice key={`p${f.key}`} on={cover.kind === 'poster' && cover.key === f.key} onPress={() => setCover({ kind: 'poster', key: f.key })} label={`${f.title} poster`}>
                  <Image source={sized(f.poster, 64)} style={styles.coverPoster} contentFit="cover" />
                </CoverChoice>
              ))}
              {withBackdrop.map((f) => (
                <CoverChoice key={`b${f.key}`} on={cover.kind === 'backdrop' && cover.key === f.key} onPress={() => setCover({ kind: 'backdrop', key: f.key })} label={`${f.title} still`}>
                  <Image source={f.backdrop?.replace(/\/w\d+\//, '/w300/')} style={styles.coverPoster} contentFit="cover" />
                </CoverChoice>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {list ? (
          <PressableScale haptic={null} onPress={confirmDelete} style={styles.delete} accessibilityRole="button">
            <Text style={[type.body, { color: colors.danger }]}>Delete List</Text>
          </PressableScale>
        ) : null}
      </ScrollView>
    </View>
  );
}

function EmojiChip({ on, onPress, label, children }: { on: boolean; onPress: () => void; label: string; children: ReactNode }) {
  return (
    <PressableScale haptic="select" onPress={onPress} style={[styles.chip, on && styles.chipOn]} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}>
      {children}
    </PressableScale>
  );
}

function CoverChoice({ on, onPress, label, children }: { on: boolean; onPress: () => void; label: string; children: ReactNode }) {
  return (
    <PressableScale haptic="select" scale={0.95} onPress={onPress} style={[styles.choice, on && styles.choiceOn]} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}>
      {children}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl },
  cancel: { ...type.body, color: colors.accent },
  done: { ...type.headline, color: colors.accent },
  off: { opacity: 0.35 },
  body: { padding: space.lg, paddingBottom: 60, gap: space.xl },
  preview: { alignItems: 'center', marginTop: space.sm },
  name: { ...type.title2, textAlign: 'center', backgroundColor: colors.surface, borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: space.lg },
  emojiRow: { gap: 8, paddingHorizontal: 2 },
  chip: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.surfaceRaised },
  emoji: { fontSize: 22 },
  description: { ...type.callout, minHeight: 80, textAlignVertical: 'top', backgroundColor: colors.surface, borderRadius: radius.md, padding: space.lg, paddingTop: 14 },
  coverBlock: { gap: 6 },
  coverHeader: { paddingHorizontal: space.lg },
  coverRow: { gap: 10, paddingVertical: 4, paddingHorizontal: 2 },
  choice: { borderRadius: radius.poster + 3, padding: 2, borderWidth: 2, borderColor: 'transparent' },
  choiceOn: { borderColor: colors.accent },
  coverPoster: { width: 64, height: 96, borderRadius: radius.poster - 2, backgroundColor: colors.surface },
  delete: { height: 50, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
