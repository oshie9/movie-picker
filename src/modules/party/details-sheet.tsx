import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button, colors, GlassSurface, IconButton, imageCache, PressableScale, radius, RatingsRow, size, space, type,
} from '@/design';
import { useAccount } from '@/lib/account';
import { useLog } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { CastRow } from '@/modules/film-cast';
import { tmdb, TMDB_IMG, useFilmExtras } from '@/modules/film-core';
import { TrailerPill } from '@/modules/film-trailer';

import { MoodPills, moodsFor, runtimeText, useFilmFacts } from './film-facts';
import type { DeckFilm } from './swipe-deck';

/**
 * The film's details as an iOS sheet, opened by tapping a film while picking (swipe deck and the
 * final pick). What people ask before saying yes: who made it, who's in it, how long, what it's
 * rated, what critics thought, where it's streaming, the trailer, and which friends have seen it.
 * Everything comes from the cached OMDb facts and film-core's cached TMDB lookup.
 */
export function DetailsSheet({ film, plot, onClose }: { film: DeckFilm | null; plot: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const facts = useFilmFacts(film ? { imdbID: film.imdbID, tmdbId: film.tmdbId } : null);
  const genres = film?.genres.length ? film.genres : facts?.genres ?? [];
  const minutes = film?.runtimeMinutes ?? facts?.runtimeMinutes ?? null;
  const moods = film ? moodsFor(genres, minutes, facts?.imdbRating, { max: 3, year: film.year }) : [];
  const imdbID = film?.imdbID ?? facts?.imdbID ?? null;
  const rated = facts?.rated && facts.rated !== 'Not Rated' && facts.rated !== 'Unrated' ? facts.rated : null;
  const metaBits = film ? [film.year, runtimeText(minutes)].filter(Boolean) : [];

  return (
    <Modal visible={!!film} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {film ? (
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
            <View style={styles.art}>
              {film.backdrop || film.poster ? (
                <Image cachePolicy={imageCache} source={film.backdrop ?? film.poster} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
              ) : null}
              <LinearGradient colors={['rgba(28,28,30,0)', SHEET]} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
            </View>

            <View style={styles.body}>
              {film.wildcard ? <Text style={styles.eyebrow}>WILDCARD · A HIDDEN GEM FOR YOU</Text>
                : film.reason ? <Text style={styles.eyebrow}>{film.reason.toUpperCase()}</Text> : null}
              <Text style={styles.title}>{film.title}</Text>

              {/* Year · PG-13 · 2h 10m, then the genres. */}
              <View style={styles.metaRow}>
                {metaBits.map((m, i) => (
                  <Text key={m} style={styles.meta}>{i ? '·  ' : ''}{m}</Text>
                ))}
                {rated ? <View style={styles.rated}><Text style={styles.ratedText}>{rated}</Text></View> : null}
              </View>
              {genres.length ? <Text style={styles.genres}>{genres.join(', ')}</Text> : null}

              <View style={styles.scores}>
                <RatingsRow imdb={facts?.imdbRating} rottenTomatoes={facts?.rottenTomatoes} />
                <Metacritic score={facts?.metacritic} />
              </View>

              {moods.length ? <View style={styles.moods}><MoodPills moods={moods} align="start" /></View> : null}

              <Text style={styles.plot}>{plot ?? facts?.summary ?? 'No summary available.'}</Text>

              {imdbID ? <View style={styles.trailer}><TrailerPill imdbID={imdbID} /></View> : null}

              {facts?.director || facts?.actors.length ? (
                <GlassSurface intensity={28} style={styles.credits}>
                  {facts.director ? <Credit label="Director" value={facts.director} /> : null}
                  {facts.actors.length ? (
                    <Credit label="Starring" value={facts.actors.slice(0, 4).join(', ')} border={!!facts.director} />
                  ) : null}
                </GlassSurface>
              ) : null}
            </View>

            {imdbID ? <WhereToWatch imdbID={imdbID} title={film.title} /> : null}
            {imdbID ? <FriendsSeen imdbID={imdbID} /> : null}
            {imdbID ? <View style={styles.cast}><CastRow imdbID={imdbID} /></View> : null}
          </ScrollView>
          <IconButton icon="xmark" onPress={onClose} accessibilityLabel="Close" size={30} haptic="tap" style={styles.close} />
        </View>
      ) : null}
    </Modal>
  );
}

const SHEET = '#1C1C1E';

function Credit({ label, value, border }: { label: string; value: string; border?: boolean }) {
  return (
    <View style={[styles.creditRow, border && styles.creditBorder]}>
      <Text style={styles.creditLabel}>{label}</Text>
      <Text style={styles.creditValue}>{value}</Text>
    </View>
  );
}

/** Metacritic's square: green 61+, yellow 40–60, red below, as on metacritic.com. */
function Metacritic({ score }: { score: string | null | undefined }) {
  const n = score ? parseInt(score, 10) : NaN;
  if (!Number.isFinite(n)) return null;
  const bg = n >= 61 ? '#00CE7A' : n >= 40 ? '#FFBD3F' : '#FF6874';
  return (
    <View style={styles.mc} accessibilityLabel={`Metacritic ${n}`}>
      <View style={[styles.mcBox, { backgroundColor: bg }]}><Text style={styles.mcScore}>{n}</Text></View>
      <Text style={styles.mcLabel}>Metacritic</Text>
    </View>
  );
}

type Provider = { provider_id: number; provider_name: string; logo_path: string | null; display_priority?: number };
type ProviderRegion = { link?: string; flatrate?: Provider[]; free?: Provider[]; ads?: Provider[]; rent?: Provider[]; buy?: Provider[] };

/** The phone's region ("GB" from "en-GB"), for streaming availability. US when unknown. */
function region(): string {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale;
    const r = tag.split(/[-_]/).find((p, i) => i > 0 && /^[A-Za-z]{2}$/.test(p));
    return r ? r.toUpperCase() : 'US';
  } catch {
    return 'US';
  }
}

/** Streaming services first, then free, then rent or buy. Logos from TMDB (data by JustWatch). */
export function WhereToWatch({ imdbID, title }: { imdbID: string; title: string }) {
  const extras = useFilmExtras(imdbID);
  const tmdbId = extras?.tmdbId ?? null;
  const [data, setData] = useState<{ id: number; r: ProviderRegion | null } | null>(null);
  useEffect(() => {
    if (!tmdbId) return;
    let alive = true;
    tmdb<{ results?: Record<string, ProviderRegion> }>(`/movie/${tmdbId}/watch/providers`).then((res) => {
      if (alive) setData({ id: tmdbId, r: res?.results?.[region()] ?? null });
    });
    return () => { alive = false; };
  }, [tmdbId]);
  if (extras === null) return null;
  const r = data?.id === tmdbId ? data.r : undefined;
  const stream = [...(r?.flatrate ?? []), ...(r?.free ?? []), ...(r?.ads ?? [])];
  const kind = stream.length ? 'Stream' : r?.rent?.length ? 'Rent' : r?.buy?.length ? 'Buy' : null;
  const list = (stream.length ? stream : r?.rent?.length ? r.rent : r?.buy ?? [])
    .filter((p, i, a) => a.findIndex((q) => q.provider_id === p.provider_id) === i)
    .sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))
    .slice(0, 6);
  const link = tmdbId ? `https://www.themoviedb.org/movie/${tmdbId}/watch?locale=${region()}`
    : `https://www.justwatch.com/search?q=${encodeURIComponent(title)}`;
  const open = () => { Linking.openURL(link).catch(() => {}); };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Where to Watch</Text>
      {r === undefined ? (
        <View style={styles.providers}>
          {[0, 1, 2].map((i) => <View key={i} style={[styles.logo, styles.logoEmpty]} />)}
        </View>
      ) : list.length ? (
        <>
          <Text style={styles.sectionSub}>{kind === 'Stream' ? 'Streaming now' : kind === 'Rent' ? 'To rent' : 'To buy'}</Text>
          <View style={styles.providers}>
            {list.map((p) => (
              <PressableScale key={p.provider_id} onPress={open} style={styles.provider} accessibilityRole="link"
                accessibilityLabel={`${kind} on ${p.provider_name}`}>
                {p.logo_path ? (
                  <Image cachePolicy={imageCache} source={`${TMDB_IMG}/w92${p.logo_path}`} style={styles.logo} />
                ) : <View style={[styles.logo, styles.logoEmpty]} />}
                <Text style={styles.providerName} numberOfLines={1}>{p.provider_name}</Text>
              </PressableScale>
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.sectionSub}>Not streaming where you are right now.</Text>
      )}
      <Button title="All Options" icon="arrow.up.right" variant="secondary" haptic="tap" onPress={open}
        style={styles.allOptions} accessibilityLabel="See all places to watch" />
    </View>
  );
}

type Seen = { user_id: string; rating: number | null };

/** "Seen by" avatars: you, plus any friends whose shared log has it as watched. Hidden when nobody has. */
function FriendsSeen({ imdbID }: { imdbID: string }) {
  const { friends } = useAccount();
  const log = useLog();
  const mine = log.get(imdbID);
  const ids = friends.map((f) => f.id).join(',');
  const [rows, setRows] = useState<{ id: string; seen: Seen[] } | null>(null);
  useEffect(() => {
    if (!supabase || !ids) return;
    let alive = true;
    supabase.from('log_entries').select('user_id, rating').eq('imdb_id', imdbID).eq('status', 'watched').in('user_id', ids.split(','))
      .then(({ data }) => { if (alive) setRows({ id: imdbID, seen: (data as Seen[] | null) ?? [] }); });
    return () => { alive = false; };
  }, [imdbID, ids]);

  const people: { name: string; rating: number | null }[] = [];
  if (mine?.status === 'watched') people.push({ name: 'You', rating: mine.rating ?? null });
  for (const s of rows?.id === imdbID ? rows.seen : []) {
    const f = friends.find((x) => x.id === s.user_id);
    if (f) people.push({ name: f.name || 'Friend', rating: s.rating });
  }
  if (!people.length) return null;
  const names = people.map((p) => p.name);
  const line = names.length <= 3 ? names.join(', ').replace(/, ([^,]*)$/, ' and $1') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Seen It</Text>
      <View style={styles.seenRow}>
        <View style={styles.avatars}>
          {people.slice(0, 5).map((p, i) => (
            <View key={`${p.name}${i}`} style={[styles.avatar, i > 0 && { marginLeft: -10 }]}>
              <Text style={styles.avatarText}>{p.name.slice(0, 1).toUpperCase()}</Text>
            </View>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.seenText} numberOfLines={2}>{line}</Text>
          {people.some((p) => p.rating) ? (
            <View style={styles.seenRatings}>
              {people.filter((p) => p.rating).slice(0, 3).map((p) => (
                <View key={p.name} style={styles.seenRating}>
                  <SymbolView name="star.fill" size={11} tintColor={colors.primaryFill} />
                  <Text style={styles.seenRatingText}>{p.name} {p.rating}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: SHEET },
  art: { height: 280 },
  body: { paddingHorizontal: size.gutter, gap: 6, marginTop: -28 },
  eyebrow: { ...type.eyebrow },
  title: { ...type.title1, fontWeight: '800', letterSpacing: -0.5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  meta: { ...type.subheadline },
  rated: {
    borderWidth: 1, borderColor: 'rgba(235,235,245,0.45)', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, marginLeft: 2,
  },
  ratedText: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.4, color: colors.textSecondary },
  genres: { ...type.subheadline },
  scores: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.lg, marginTop: space.sm },
  mc: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mcBox: { minWidth: 24, height: 22, borderRadius: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  mcScore: { fontSize: 13, fontWeight: '800', color: '#111', fontVariant: ['tabular-nums'] },
  mcLabel: { ...type.footnote, fontWeight: '600', color: colors.text },
  moods: { marginTop: space.sm },
  plot: { ...type.body, lineHeight: 24, color: colors.textOnArt, marginTop: space.md },
  trailer: { marginTop: space.lg, alignItems: 'flex-start' },
  credits: { marginTop: space.xl, borderRadius: radius.md, paddingHorizontal: space.lg },
  creditRow: { paddingVertical: 12, gap: 2 },
  creditBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  creditLabel: { ...type.footnote },
  creditValue: { ...type.callout },
  section: { paddingHorizontal: size.gutter, marginTop: space.xxl, gap: 6 },
  sectionTitle: { ...type.title3 },
  sectionSub: { ...type.footnote },
  providers: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, marginTop: space.sm },
  provider: { width: 64, alignItems: 'center', gap: 6 },
  logo: { width: 56, height: 56, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  logoEmpty: { backgroundColor: colors.fill },
  providerName: { ...type.caption, fontWeight: '500', textAlign: 'center', width: 64 },
  allOptions: { alignSelf: 'flex-start', height: size.buttonSmall, paddingHorizontal: 16, marginTop: space.md },
  seenRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  avatars: { flexDirection: 'row' },
  avatar: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: SHEET,
  },
  avatarText: { ...type.headline, fontSize: 15 },
  seenText: { ...type.callout },
  seenRatings: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: 3 },
  seenRating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  seenRatingText: { ...type.footnote },
  cast: { marginTop: space.xxl },
  close: { position: 'absolute', top: 14, right: 16 },
});
