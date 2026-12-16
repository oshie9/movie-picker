import { useCallback, useEffect, useRef, useState } from 'react';

import { discoverFilms } from './api';
import type { LogRow, Party, PartyFilm, PartyMember, PartyVote } from './social-types';
import { starString } from './store';
import { supabase } from './supabase';

export const DECK_SIZE = 20;

function db() {
  if (!supabase) throw new Error('Parties are not set up yet.');
  return supabase;
}

export async function createParty(): Promise<Party> {
  const { data, error } = await db().rpc('create_party');
  if (error) throw error;
  return data as Party;
}

export async function joinParty(code: string): Promise<Party> {
  const { data, error } = await db().rpc('join_party', { code });
  if (error) throw error;
  return data as Party;
}

export async function setMode(partyId: string, mode: Party['mode']) {
  const { error } = await db().from('parties').update({ mode }).eq('id', partyId);
  if (error) throw error;
  if (mode === 'unseen') {
    const { error: e } = await db().from('party_members').update({ counts_history: true }).eq('party_id', partyId);
    if (e) throw e;
  }
}

export async function setCountsHistory(partyId: string, userId: string, counts: boolean) {
  const { error } = await db().from('party_members').update({ counts_history: counts })
    .eq('party_id', partyId).eq('user_id', userId);
  if (error) throw error;
}

export async function vote(partyId: string, userId: string, imdbID: string, liked: boolean) {
  const { error } = await db().from('party_votes')
    .upsert({ party_id: partyId, user_id: userId, imdb_id: imdbID, liked }, { ignoreDuplicates: true });
  if (error) throw error;
}

export async function markFinished(partyId: string, userId: string) {
  const { error } = await db().from('party_members').update({ finished: true })
    .eq('party_id', partyId).eq('user_id', userId);
  if (error) throw error;
}

export async function leaveParty(partyId: string, userId: string) {
  const { error } = await db().from('party_members').delete().eq('party_id', partyId).eq('user_id', userId);
  if (error) throw error;
}

const names = (list: string[]) =>
  list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;

type Candidate = Omit<PartyFilm, 'party_id' | 'position' | 'reason'> & {
  score: number;
  wants: string[];
  fans: { name: string; rating: number | null; favorite: boolean }[];
};

/**
 * Builds the shared deck from everyone's logs.
 * - Films seen by any member whose history counts are left out.
 * - Films on members' watchlists score highest, more so when several people want them.
 * - Films a non-counting member watched and rated well come next (their recommendations).
 * - If that gives fewer than DECK_SIZE films, well-loved films from TMDB fill the rest.
 */
export function rankCandidates(members: PartyMember[], logs: LogRow[]) {
  const nameOf = new Map(members.map((m) => [m.user_id, m.profiles?.name ?? 'Someone']));
  const counting = new Set(members.filter((m) => m.counts_history).map((m) => m.user_id));
  const seen = new Set(logs.filter((l) => l.status === 'watched' && counting.has(l.user_id)).map((l) => l.imdb_id));

  const candidates = new Map<string, Candidate>();
  for (const l of logs) {
    if (seen.has(l.imdb_id)) continue;
    const name = nameOf.get(l.user_id) ?? 'Someone';
    let points = 0;
    if (l.status === 'watchlist') points = 3;
    else {
      const rating = l.rating == null ? null : Number(l.rating);
      points = (rating ?? 3) - 2 + (l.favorite ? 1.5 : 0);
    }
    if (points <= 0) continue;
    const c = candidates.get(l.imdb_id) ?? {
      imdb_id: l.imdb_id, title: l.title, year: l.year, poster: l.poster, backdrop: l.backdrop,
      genres: l.genres ?? [], runtime_minutes: l.runtime_minutes, score: 0, wants: [], fans: [],
    };
    c.score += points;
    if (l.status === 'watchlist') c.wants.push(name);
    else c.fans.push({ name, rating: l.rating == null ? null : Number(l.rating), favorite: l.favorite });
    candidates.set(l.imdb_id, c);
  }

  const ranked = [...candidates.values()]
    .map((c) => ({ c, key: c.score + Math.random() * 2 }))
    .sort((a, b) => b.key - a.key)
    .map(({ c }) => c);

  const reasonFor = (c: Candidate) => {
    if (c.wants.length) return `On ${names(c.wants)}’s watchlist`;
    const fan = [...c.fans].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];
    if (!fan) return null;
    if (fan.rating) return `${fan.name} rated it ${starString(fan.rating)}`;
    return fan.favorite ? `One of ${fan.name}’s favourites` : `${fan.name} recommends it`;
  };

  return { ranked, seen, reasonFor };
}

export async function startParty(party: Party, members: PartyMember[]) {
  const client = db();
  const ids = members.map((m) => m.user_id);
  const { data: logs, error } = await client.from('log_entries').select('*').in('user_id', ids);
  if (error) throw error;

  const { ranked, seen, reasonFor } = rankCandidates(members, (logs ?? []) as LogRow[]);
  const deck: Omit<PartyFilm, 'position'>[] = ranked.slice(0, DECK_SIZE).map((c) => ({
    party_id: party.id, imdb_id: c.imdb_id, title: c.title, year: c.year, poster: c.poster,
    backdrop: c.backdrop, genres: c.genres, runtime_minutes: c.runtime_minutes, reason: reasonFor(c),
  }));

  if (deck.length < DECK_SIZE) {
    const exclude = new Set([...seen, ...deck.map((d) => d.imdb_id)]);
    const extra = await discoverFilms(DECK_SIZE - deck.length, exclude);
    for (const f of extra) {
      deck.push({
        party_id: party.id, imdb_id: f.imdbID, title: f.title, year: f.year, poster: f.poster,
        backdrop: f.backdrop, genres: f.genres, runtime_minutes: f.runtimeMinutes, reason: 'Crowd favourite',
      });
    }
  }
  if (!deck.length) throw new Error('Could not find any films for this party. Check your connection and try again.');

  // Mix the crowd favourites in with the group's own picks rather than leaving them all at the end.
  const own = deck.filter((d) => d.reason !== 'Crowd favourite');
  const extra = deck.filter((d) => d.reason === 'Crowd favourite');
  const mixed: Omit<PartyFilm, 'position'>[] = [];
  while (own.length || extra.length) {
    if (own.length) mixed.push(own.shift()!);
    if (own.length) mixed.push(own.shift()!);
    if (extra.length) mixed.push(extra.shift()!);
  }

  const { error: d } = await client.from('party_films').delete().eq('party_id', party.id);
  if (d) throw d;
  const { error: i } = await client.from('party_films').insert(mixed.map((f, position) => ({ ...f, position })));
  if (i) throw i;
  const { error: u } = await client.from('parties').update({ status: 'swiping' }).eq('id', party.id);
  if (u) throw u;
}

export type PartyState = {
  party: Party;
  members: PartyMember[];
  films: PartyFilm[];
  votes: PartyVote[];
};

/** Keeps a party's state fresh by checking the server every two seconds while the screen is open. */
export function useLiveParty(partyId: string) {
  const [state, setState] = useState<PartyState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const films = useRef<PartyFilm[]>([]);

  const load = useCallback(async () => {
    const client = db();
    const [p, m] = await Promise.all([
      client.from('parties').select('*').eq('id', partyId).maybeSingle(),
      client.from('party_members').select('party_id, user_id, counts_history, finished, profiles(name)')
        .eq('party_id', partyId).order('joined_at'),
    ]);
    if (p.error) throw p.error;
    if (m.error) throw m.error;
    if (!p.data) throw new Error('This party no longer exists, or you left it.');
    const party = p.data as Party;
    let votes: PartyVote[] = [];
    if (party.status !== 'lobby') {
      if (!films.current.length) {
        const f = await client.from('party_films').select('*').eq('party_id', partyId).order('position');
        if (f.error) throw f.error;
        films.current = (f.data ?? []) as PartyFilm[];
      }
      const v = await client.from('party_votes').select('user_id, imdb_id, liked').eq('party_id', partyId);
      if (v.error) throw v.error;
      votes = (v.data ?? []) as PartyVote[];
    } else {
      films.current = [];
    }
    setState({ party, members: (m.data ?? []) as unknown as PartyMember[], films: films.current, votes });
    setError(null);
  }, [partyId]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        await load();
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Could not reach the party');
      }
      if (alive) timer = setTimeout(tick, 2000);
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [load]);

  return { state, error, reload: load };
}

/** Films ranked by how many people liked them, for when there is no unanimous match. */
export function shortlist(films: PartyFilm[], votes: PartyVote[]) {
  const likes = new Map<string, number>();
  for (const v of votes) if (v.liked) likes.set(v.imdb_id, (likes.get(v.imdb_id) ?? 0) + 1);
  return films
    .map((f) => ({ film: f, likes: likes.get(f.imdb_id) ?? 0 }))
    .filter((x) => x.likes > 0)
    .sort((a, b) => b.likes - a.likes || a.film.position - b.film.position);
}
