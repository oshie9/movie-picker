import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { type } from '@/design';

import { titleLogo, tmdbIdFor, type TitleLogo } from './tmdb';

type Props = {
  title: string;
  /** Pass whichever id you have. */
  imdbID?: string;
  tmdbId?: number;
  /** Largest box the logo may fill. Wide logos hit the width, tall ones the height. */
  maxWidth?: number;
  maxHeight?: number;
  /** Extra style for the plain-text fallback (when the film has no title logo). */
  textStyle?: TextStyle;
};

/**
 * A film's title the Apple TV way: the official title logo when TMDB has one, otherwise the title
 * in SF Pro (the iPhone system font) at a heavy weight with tight letter spacing.
 */
export function TitleArt({ title, imdbID, tmdbId, maxWidth = 280, maxHeight = 110, textStyle }: Props) {
  const key = imdbID ?? String(tmdbId);
  const [logo, setLogo] = useState<{ key: string; logo: TitleLogo | null } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = tmdbId ?? (imdbID ? await tmdbIdFor(imdbID) : null);
      const found = id != null ? await titleLogo(id) : null;
      if (!cancelled) setLogo({ key, logo: found });
    })();
    return () => { cancelled = true; };
  }, [key, imdbID, tmdbId]);

  const current = logo?.key === key ? logo : null;
  // Keep the space steady while the logo is being looked up, so the page doesn't jump.
  if (!current) return <View style={{ height: maxHeight * 0.6 }} />;

  if (current.logo && failed !== current.logo.uri) {
    const { uri, aspectRatio } = current.logo;
    const width = Math.min(maxWidth, maxHeight * aspectRatio);
    return (
      <Image
        source={uri}
        style={{ width, height: width / aspectRatio }}
        contentFit="contain"
        transition={200}
        accessibilityLabel={title}
        accessibilityRole="header"
        onError={() => setFailed(uri)}
      />
    );
  }
  return (
    <Text style={[styles.text, textStyle]} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">
      {title}
    </Text>
  );
}

const styles = StyleSheet.create({
  // No fontFamily: iOS uses SF Pro, the font Apple TV uses.
  text: type.display,
});
