import { Host, Image, Menu, Picker, Text } from '@expo/ui/swift-ui';
import { buttonStyle, labelStyle, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';

import { colors, haptics } from '@/design';

import { setMyMoviesSetting, useMyMoviesSettings } from './settings';
import { dirLabels, SORT_OPTIONS, type SortDir, type SortKey } from './sort';

/**
 * Round sort button that opens a native iOS menu, like the sort menus in Photos and Files:
 * a checked list of sort keys, the direction, then Genre and Decade filters. Remembered on the device.
 */
type Props = { genres: string[]; decades: number[] };

const ANY = 'any';

export function SortMenu({ genres, decades }: Props) {
  const { sortKey, sortDir, filterGenre, filterDecade } = useMyMoviesSettings();
  const dirs = dirLabels(sortKey);
  const order: SortDir[] = sortKey === 'title' ? ['asc', 'desc'] : ['desc', 'asc'];
  const active = sortKey !== 'recent' || sortDir !== 'desc' || filterGenre != null || filterDecade != null;

  const chooseKey = (key: SortKey) => {
    haptics.select();
    if (key === sortKey) {
      setMyMoviesSetting('sortDir', sortDir === 'asc' ? 'desc' : 'asc');
      return;
    }
    setMyMoviesSetting('sortKey', key);
    setMyMoviesSetting('sortDir', SORT_OPTIONS.find((o) => o.key === key)!.defaultDir);
  };

  return (
    <Host matchContents colorScheme="dark" seedColor={colors.text}>
      <Menu
        label={
          <Image
            systemName={active ? 'line.3.horizontal.decrease.circle.fill' : 'line.3.horizontal.decrease'}
            size={17}
            color={active ? colors.accent : colors.text}
          />
        }
        modifiers={[buttonStyle('glass'), labelStyle('iconOnly')]}
      >
        <Picker<string>
          label="Sort By"
          selection={sortKey}
          onSelectionChange={(k) => chooseKey(k as SortKey)}
          modifiers={[pickerStyle('inline')]}
        >
          {SORT_OPTIONS.map((o) => (
            <Text key={o.key} modifiers={[tag(o.key)]}>{o.label}</Text>
          ))}
        </Picker>
        <Picker<string>
          label="Order"
          selection={sortDir}
          onSelectionChange={(d) => {
            haptics.select();
            setMyMoviesSetting('sortDir', d as SortDir);
          }}
          modifiers={[pickerStyle('inline')]}
        >
          {order.map((d) => (
            <Text key={d} modifiers={[tag(d)]}>{dirs[d]}</Text>
          ))}
        </Picker>
        <Menu label={filterGenre ?? 'Genre'} systemImage="theatermasks">
          <Picker<string>
            label="Genre"
            selection={filterGenre ?? ANY}
            onSelectionChange={(g) => {
              haptics.select();
              setMyMoviesSetting('filterGenre', g === ANY ? null : g);
            }}
            modifiers={[pickerStyle('inline')]}
          >
            {[ANY, ...genres].map((g) => (
              <Text key={g} modifiers={[tag(g)]}>{g === ANY ? 'Any Genre' : g}</Text>
            ))}
          </Picker>
        </Menu>
        <Menu label={filterDecade != null ? `${filterDecade}s` : 'Decade'} systemImage="calendar">
          <Picker<string>
            label="Decade"
            selection={filterDecade != null ? String(filterDecade) : ANY}
            onSelectionChange={(d) => {
              haptics.select();
              setMyMoviesSetting('filterDecade', d === ANY ? null : Number(d));
            }}
            modifiers={[pickerStyle('inline')]}
          >
            {[ANY, ...decades.map(String)].map((d) => (
              <Text key={d} modifiers={[tag(d)]}>{d === ANY ? 'Any Decade' : `${d}s`}</Text>
            ))}
          </Picker>
        </Menu>
      </Menu>
    </Host>
  );
}
