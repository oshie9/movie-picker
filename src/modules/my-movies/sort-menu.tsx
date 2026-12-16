import * as Haptics from 'expo-haptics';
import { Host, Image, Menu, Picker, Text } from '@expo/ui/swift-ui';
import { buttonStyle, labelStyle, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';

import { colors } from '@/constants/theme';

import { setMyMoviesSetting, useMyMoviesSettings } from './settings';
import { dirLabels, SORT_OPTIONS, type SortDir, type SortKey } from './sort';

/**
 * Round sort button that opens a native iOS menu, like the sort menus in Photos and Files:
 * a checked list of sort keys, then the direction. The choice is remembered on the device.
 */
export function SortMenu() {
  const { sortKey, sortDir } = useMyMoviesSettings();
  const dirs = dirLabels(sortKey);
  const order: SortDir[] = sortKey === 'title' ? ['asc', 'desc'] : ['desc', 'asc'];
  const active = sortKey !== 'recent' || sortDir !== 'desc';

  const chooseKey = (key: SortKey) => {
    Haptics.selectionAsync();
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
            Haptics.selectionAsync();
            setMyMoviesSetting('sortDir', d as SortDir);
          }}
          modifiers={[pickerStyle('inline')]}
        >
          {order.map((d) => (
            <Text key={d} modifiers={[tag(d)]}>{dirs[d]}</Text>
          ))}
        </Picker>
      </Menu>
    </Host>
  );
}
