/**
 * My Movies module: the logged-films grid (tab "My Movies") and its settings.
 * Everything for that page lives in this folder. Other pages should import only from here.
 */
export { MyMoviesScreen } from './guarded-screen';
export { MyMoviesSettingsSection } from './settings-section';
export { SearchScreen } from './search-screen';
export { useMyMoviesSettings, type MyMoviesSettings } from './settings';
