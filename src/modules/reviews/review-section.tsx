import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { colors, PressableScale, radius, space, type } from '@/design';
import type { LogEntry } from '@/lib/types';

import { SpoilerText } from './spoiler-text';

/**
 * Sits inside the film page's rating card. Appears once the film is rated (or already has a
 * review): "Write a Review", or your review with Edit. Opens the full-screen editor.
 */
export function ReviewSection({ entry }: { entry: LogEntry | undefined }) {
  const router = useRouter();
  if (!entry || (!entry.rating && !entry.review)) return null;
  const open = () => router.push(`/review/${entry.imdbID}`);
  const review = entry.review;

  if (!review) {
    return (
      <PressableScale onPress={open} style={styles.write} accessibilityRole="button" accessibilityLabel="Write a review">
        <SymbolView name="square.and.pencil" size={17} weight="semibold" tintColor={colors.accent} />
        <Text style={styles.writeText}>Write a Review</Text>
        <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textTertiary} />
      </PressableScale>
    );
  }

  return (
    <View style={styles.review}>
      <View style={styles.header}>
        <Text style={type.eyebrow}>YOUR REVIEW</Text>
        {review.spoiler ? <View style={styles.tag}><Text style={styles.tagText}>Spoilers</Text></View> : null}
        <View style={{ flex: 1 }} />
        <PressableScale onPress={open} hitSlop={10} accessibilityRole="button" accessibilityLabel="Edit review">
          <Text style={styles.edit}>Edit</Text>
        </PressableScale>
      </View>
      <PressableScale onPress={open} haptic={null} scale={0.99} accessibilityLabel="Your review">
        <Text style={styles.text}>{review.text}</Text>
      </PressableScale>
    </View>
  );
}

/** One-line quote of a review for lists (Profile's Recently Logged). Spoilers stay blurred. */
export function ReviewSnippet({ entry }: { entry: LogEntry }) {
  if (!entry.review) return null;
  return <SpoilerText text={`“${entry.review.text}”`} spoiler={entry.review.spoiler} numberOfLines={2} style={styles.snippet} />;
}

const styles = StyleSheet.create({
  write: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xs,
    backgroundColor: colors.surfaceRaised, borderRadius: radius.md, paddingHorizontal: 14, height: 48,
  },
  writeText: { ...type.headline, flex: 1 },
  review: { marginTop: space.xs, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator, gap: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tag: { backgroundColor: colors.fill, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { ...type.caption, fontSize: 11, color: colors.text },
  edit: { ...type.subheadline, color: colors.accent, fontWeight: '600' },
  text: { ...type.callout, lineHeight: 23, color: colors.textOnArt },
  snippet: { ...type.footnote, color: colors.textOnArt, fontStyle: 'italic' },
});
