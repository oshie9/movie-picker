import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, LinearTransition, type ScrollHandlerProcessed } from 'react-native-reanimated';

import { colors, PressableScale, radius, spring, TILE_PRESS_SCALE, type } from '@/design';

import { ListCoverArt, PEEK } from './cover';
import { ListEditor } from './editor-sheet';
import { useLists, type FilmList } from './store';

const SIDE = 12;
const INNER = 8;
const GAP = 4;
const NEW = 'new' as const;
type Item = FilmList | typeof NEW;

type Props = {
  /** The Movies page header (title + tabs), so the page scrolls as one. */
  header: ReactNode;
  onScroll: ScrollHandlerProcessed<Record<string, unknown>>;
  contentStyle?: StyleProp<ViewStyle>;
};

const layout = LinearTransition.springify().damping(spring.snappy.damping).stiffness(spring.snappy.stiffness);

/** The Lists tab of Movies: your collections as stacked covers, two to a row, like albums in Photos. */
export function ListsCollection({ header, onScroll, contentStyle }: Props) {
  const lists = useLists();
  const { width } = useWindowDimensions();
  const [creating, setCreating] = useState(false);
  const cell = Math.floor((width - SIDE * 2 - INNER * 4 - GAP) / 2);
  const data: Item[] = [NEW, ...lists];

  return (
    <>
      <Animated.FlatList
        data={data}
        onScroll={onScroll}
        scrollEventThrottle={16}
        numColumns={2}
        keyExtractor={(i) => (i === NEW ? NEW : i.id)}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={[styles.content, contentStyle]}
        contentInsetAdjustmentBehavior="never"
        itemLayoutAnimation={layout}
        ListHeaderComponent={<View>{header}</View>}
        ListFooterComponent={
          lists.length ? undefined : (
            <Animated.Text entering={FadeIn.duration(300)} style={styles.hint}>
              Make lists for anything: comfort films, a director deep dive, Halloween night. They can hold films you haven&apos;t seen yet.
            </Animated.Text>
          )
        }
        renderItem={({ item }) =>
          item === NEW ? <NewTile width={cell} onPress={() => setCreating(true)} /> : <ListTile list={item} width={cell} />
        }
      />
      <ListEditor visible={creating} onClose={(id) => { setCreating(false); if (id) setTimeout(() => router.push({ pathname: '/list/[id]', params: { id } }), 250); }} />
    </>
  );
}

function ListTile({ list, width }: { list: FilmList; width: number }) {
  const n = list.films.length;
  return (
    <Animated.View entering={FadeIn.duration(220)} style={styles.item}>
      <PressableScale
        scale={TILE_PRESS_SCALE}
        onPress={() => router.push({ pathname: '/list/[id]', params: { id: list.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${list.name}, ${n} ${n === 1 ? 'film' : 'films'}`}
      >
        <ListCoverArt list={list} width={width} />
        <Text style={styles.name} numberOfLines={1}>{list.emoji ? `${list.emoji} ` : ''}{list.name}</Text>
        <Text style={styles.count}>{n === 0 ? 'Empty' : `${n} ${n === 1 ? 'film' : 'films'}`}{list.ranked && n ? ' · Ranked' : ''}</Text>
      </PressableScale>
    </Animated.View>
  );
}

function NewTile({ width, onPress }: { width: number; onPress: () => void }) {
  return (
    <View style={styles.item}>
      <PressableScale scale={TILE_PRESS_SCALE} onPress={onPress} accessibilityRole="button" accessibilityLabel="New list">
        <View style={{ height: PEEK }} />
        <View style={[styles.newCard, { width, height: Math.round(width * 1.5) }]}>
          <View style={styles.plus}>
            <SymbolView name="plus" size={22} weight="semibold" tintColor={colors.onPrimary} />
          </View>
        </View>
        <Text style={styles.name}>New List</Text>
        <Text style={styles.count}> </Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SIDE },
  item: { paddingHorizontal: INNER, marginBottom: 18 },
  name: { ...type.headline, fontSize: 15, marginTop: 8 },
  count: { ...type.footnote, marginTop: 1 },
  newCard: {
    borderRadius: radius.poster, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  plus: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryFill, alignItems: 'center', justifyContent: 'center' },
  hint: { ...type.footnote, textAlign: 'center', paddingHorizontal: 32, marginTop: 4 },
});
