import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/design';
import { getFilm } from '@/lib/api';
import { imdbIdFor } from '@/modules/film-core';

/** The quiet details shown under a poster in Party: what the film is, how long, how good, what it feels like. */
export type FilmFacts = {
  imdbID: string | null;
  title: string | null;
  year: string | null;
  runtimeMinutes: number | null;
  genres: string[];
  summary: string | null;
  imdbRating: string | null;
  rottenTomatoes: string | null;
};

type Ref = { imdbID?: string | null; tmdbId?: number | null };

const cache = new Map<string, Promise<FilmFacts | null>>();
const done = new Map<string, FilmFacts | null>();
const keyOf = (r: Ref) => (r.imdbID ? r.imdbID : r.tmdbId ? `tmdb:${r.tmdbId}` : null);

async function load(r: Ref): Promise<FilmFacts | null> {
  const id = r.imdbID ?? (r.tmdbId ? await imdbIdFor(r.tmdbId) : null);
  if (!id) return null;
  try {
    const f = await getFilm(id);
    return {
      imdbID: id, title: f.title, year: f.year, runtimeMinutes: f.runtimeMinutes, genres: f.genres,
      summary: f.logline, imdbRating: f.imdbRating, rottenTomatoes: f.rottenTomatoes,
    };
  } catch {
    return null;
  }
}

/** Starts (or reuses) the lookup for a film. Each film is fetched once per app session. */
export function filmFacts(r: Ref) {
  const k = keyOf(r);
  if (!k) return Promise.resolve(null);
  let p = cache.get(k);
  if (!p) {
    p = load(r).then((f) => {
      done.set(k, f);
      if (!f) cache.delete(k); // offline: try again next time
      return f;
    });
    cache.set(k, p);
  }
  return p;
}

/** Ratings, runtime and the IMDb logline for a film, loaded lazily and cached. Null until known. */
export function useFilmFacts(r: Ref | null | undefined): FilmFacts | null {
  const k = r ? keyOf(r) : null;
  const imdbID = r?.imdbID ?? null;
  const tmdbId = r?.tmdbId ?? null;
  const [state, setState] = useState<{ k: string; f: FilmFacts | null } | null>(null);
  useEffect(() => {
    if (!k || done.has(k)) return;
    let alive = true;
    filmFacts({ imdbID, tmdbId }).then((f) => { if (alive) setState({ k, f }); });
    return () => { alive = false; };
  }, [k, imdbID, tmdbId]);
  if (!k) return null;
  return done.get(k) ?? (state?.k === k ? state.f : null);
}

/** How a genre feels, in a word or two. First match wins, so the order is most telling first. */
const MOODS: [string, string][] = [
  ['Horror', 'Spine-Chilling'],
  ['Science Fiction', 'Mind-Bending'],
  ['Sci-Fi', 'Mind-Bending'],
  ['Mystery', 'Twisty'],
  ['Thriller', 'Edge of Your Seat'],
  ['Romance', 'Heartfelt'],
  ['Comedy', 'Feel-Good'],
  ['Animation', 'Whimsical'],
  ['Family', 'Cosy'],
  ['Crime', 'Gritty'],
  ['War', 'Intense'],
  ['Action', 'Adrenaline'],
  ['Fantasy', 'Escapist'],
  ['Adventure', 'Sweeping'],
  ['Documentary', 'Eye-Opening'],
  ['Music', 'Uplifting'],
  ['Musical', 'Uplifting'],
  ['Western', 'Rugged'],
  ['History', 'Epic'],
  ['Biography', 'Inspiring'],
  ['Drama', 'Moving'],
];

/** Up to two mood tags, e.g. "Mind-Bending", "Acclaimed". */
export function moodsFor(genres: string[], runtimeMinutes?: number | null, imdbRating?: string | null): string[] {
  const out: string[] = [];
  const rating = imdbRating ? parseFloat(imdbRating) : NaN;
  if (rating >= 8) out.push('Acclaimed');
  for (const [g, mood] of MOODS) {
    if (out.length >= 2) break;
    if (genres.includes(g) && !out.includes(mood)) out.push(mood);
  }
  if (out.length < 2 && runtimeMinutes) {
    if (runtimeMinutes >= 150) out.push('Epic Length');
    else if (runtimeMinutes <= 95) out.push('Quick Watch');
  }
  return out.slice(0, 2);
}

/** Small glass capsules for the mood tags. */
export function MoodPills({ moods, compact }: { moods: string[]; compact?: boolean }) {
  if (!moods.length) return null;
  return (
    <View style={styles.row}>
      {moods.map((m) => (
        <View key={m} style={[styles.pill, compact && styles.pillCompact]}>
          <Text style={[styles.text, compact && styles.textCompact]} numberOfLines={1}>{m}</Text>
        </View>
      ))}
    </View>
  );
}

export const runtimeText = (minutes: number | null | undefined) => {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  pill: {
    paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.fillOnArt,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge,
  },
  pillCompact: { paddingHorizontal: 9, paddingVertical: 3 },
  text: { fontSize: 13, fontWeight: '500', color: colors.textOnArt, letterSpacing: 0.1 },
  textCompact: { fontSize: 11.5 },
});
