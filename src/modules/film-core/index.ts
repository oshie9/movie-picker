/**
 * Film page core: the shared TMDB lookup and the on/off switches used by the film page add-on
 * modules (film-trailer, film-cast, film-stills, film-rating). Those modules import only from here.
 */
export { filmExtras, imdbIdFor, savedExtras, tmdb, TMDB_IMG, type FilmExtras, type Person, type Still, type Trailer } from './tmdb';
export { useFilmExtras } from './use-film-extras';
export { withSafety } from './safe';
export { getFilmPageSettings, setFilmPageSetting, useFilmPageSettings, type FilmPageSettings } from './settings';
export { FilmPageSettingsSection } from './settings-section';
