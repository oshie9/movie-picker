import { Switch } from 'react-native';

import { colors, haptics, ListGroup, ListRow } from '@/design';

import { setAchievements, useAchievements } from './store';

/** Settings › Achievements: turn the trophy animations off. */
export function AchievementsSettingsSection() {
  const { animate } = useAchievements();
  return (
    <ListGroup header="Achievements" footer="Rotation, light sweep and spring when you open a trophy.">
      <ListRow title="Trophy Animations" trailing={
        <Switch value={animate} onValueChange={(v) => { haptics.select(); setAchievements({ animate: v }); }}
          trackColor={{ true: colors.accent, false: colors.fill }} accessibilityLabel="Trophy animations" />
      } />
    </ListGroup>
  );
}
