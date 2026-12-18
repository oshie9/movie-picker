import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import { ActionTile, imageCache } from '@/design';
import { useFilmExtras, useFilmPageSettings } from '@/modules/film-core';

import { availabilityIn, useProviderResults, useRegion } from './data';
import { openWhereToWatch } from './sheet';

/**
 * "Where to Watch" tile for the film page's action row. When the film streams in your region the
 * play icon becomes that service's logo. Hidden when switched off or when TMDB doesn't know the film.
 */
export function WhereToWatchTile({ imdbID, title }: { imdbID: string; title: string }) {
  const { whereToWatch: enabled } = useFilmPageSettings();
  const extras = useFilmExtras(imdbID);
  const results = useProviderResults(enabled ? extras?.tmdbId : null);
  const region = useRegion();
  if (!enabled || extras === null) return null;
  const top = extras && results ? availabilityIn(results, region, extras.tmdbId).stream[0] : undefined;
  return (
    <ActionTile title="Where to Watch" grow={1.25} icon={top?.logo ? undefined : 'play.fill'} haptic="tap"
      art={top?.logo ? <Image source={top.logo} cachePolicy={imageCache} style={styles.logo} transition={200} /> : undefined}
      accessibilityLabel={top ? `Where to Watch. Streaming on ${top.name}` : 'Where to Watch'}
      onPress={() => openWhereToWatch({ imdbID, tmdbId: extras?.tmdbId, title })} />
  );
}

const styles = StyleSheet.create({
  logo: { width: 22, height: 22, borderRadius: 5 },
});
