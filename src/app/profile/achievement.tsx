// The trophy sheet lives in its own module: src/modules/achievements.
import { AchievementScreen } from '@/modules/achievements';
import { guarded } from '@/modules/profile';

export default guarded(AchievementScreen, 'Trophy');
