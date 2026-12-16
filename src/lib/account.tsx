import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Profile } from './social-types';
import { useLog } from './store';
import { errorText, supabase } from './supabase';
import type { LogEntry } from './types';

type Status = 'off' | 'loading' | 'needs-name' | 'ready' | 'error';

type Ctx = {
  status: Status;
  error: string | null;
  profile: Profile | null;
  friends: Profile[];
  /** Creates the account on first use, or renames it. */
  saveName: (name: string) => Promise<void>;
  addFriend: (code: string) => Promise<Profile>;
  removeFriend: (id: string) => Promise<void>;
  refreshFriends: () => Promise<void>;
  retry: () => void;
};

const AccountContext = createContext<Ctx | null>(null);

function toRow(e: LogEntry, userId: string) {
  return {
    user_id: userId,
    imdb_id: e.imdbID,
    title: e.title,
    year: e.year,
    poster: e.poster,
    backdrop: e.backdrop,
    genres: e.genres,
    runtime_minutes: e.runtimeMinutes,
    status: e.status,
    rating: e.rating,
    favorite: e.favorite,
    updated_at: e.updatedAt,
  };
}

async function fetchFriends(): Promise<Profile[]> {
  if (!supabase) return [];
  const { data: links, error } = await supabase.from('friendships').select('friend_id');
  if (error) throw error;
  const ids = (links ?? []).map((l) => l.friend_id as string);
  if (!ids.length) return [];
  const { data: people, error: e2 } = await supabase.from('profiles').select('id, name, friend_code').in('id', ids);
  if (e2) throw e2;
  return ((people ?? []) as Profile[]).sort((a, b) => a.name.localeCompare(b.name));
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(supabase ? 'loading' : 'off');
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [attempt, setAttempt] = useState(0);

  // Load the signed-in account (if this phone has one) and its profile.
  useEffect(() => {
    if (!supabase) return;
    const db = supabase;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await db.auth.getSession();
        const user = data.session?.user;
        if (!user) {
          if (!cancelled) setStatus('needs-name');
          return;
        }
        const { data: row, error: e } = await db.from('profiles').select('id, name, friend_code').eq('id', user.id).maybeSingle();
        if (e) throw e;
        if (cancelled) return;
        setProfile(row);
        setStatus(row ? 'ready' : 'needs-name');
      } catch (e) {
        if (!cancelled) {
          setError(errorText(e));
          setStatus('error');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [attempt]);

  const refreshFriends = useCallback(async () => {
    if (profile) setFriends(await fetchFriends());
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    fetchFriends().then((list) => !cancelled && setFriends(list)).catch(() => {});
    return () => { cancelled = true; };
  }, [profile]);

  const saveName = useCallback(async (name: string) => {
    if (!supabase) throw new Error('Friends are not set up yet.');
    const clean = name.trim().slice(0, 40);
    if (!clean) throw new Error('Type a name first.');
    let { data } = await supabase.auth.getSession();
    if (!data.session) {
      const res = await supabase.auth.signInAnonymously();
      if (res.error) throw res.error;
      data = { session: res.data.session };
    }
    const userId = data.session!.user.id;
    const { data: row, error: e } = await supabase
      .from('profiles')
      .upsert({ id: userId, name: clean })
      .select('id, name, friend_code')
      .single();
    if (e) throw e;
    setProfile(row);
    setStatus('ready');
  }, []);

  const addFriend = useCallback(async (code: string) => {
    if (!supabase) throw new Error('Friends are not set up yet.');
    const { data, error: e } = await supabase.rpc('add_friend', { code });
    if (e) throw e;
    await refreshFriends();
    return data as Profile;
  }, [refreshFriends]);

  const removeFriend = useCallback(async (id: string) => {
    if (!supabase) return;
    const { error: e } = await supabase.rpc('remove_friend', { friend: id });
    if (e) throw e;
    await refreshFriends();
  }, [refreshFriends]);

  const retry = useCallback(() => {
    setError(null);
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  useLogSync(status === 'ready' ? profile?.id ?? null : null);

  const value = useMemo<Ctx>(
    () => ({ status, error, profile, friends, saveName, addFriend, removeFriend, refreshFriends, retry }),
    [status, error, profile, friends, saveName, addFriend, removeFriend, refreshFriends, retry],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

/**
 * Keeps a copy of this phone's log on the server so friends and parties can see it.
 * The phone stays the source of truth: the first sync after sign-in mirrors it exactly,
 * then each change is sent as it happens.
 */
function useLogSync(userId: string | null) {
  const { entries } = useLog();
  const synced = useRef<Map<string, string> | null>(null);
  const running = useRef(false);
  const pending = useRef(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!supabase || !userId) return;
    if (running.current) {
      pending.current = true;
      return;
    }
    const db = supabase;
    running.current = true;
    (async () => {
      try {
        if (!synced.current) {
          const { data: remote, error: e } = await db.from('log_entries').select('imdb_id').eq('user_id', userId);
          if (e) throw e;
          const local = new Set(entries.map((x) => x.imdbID));
          const stale = (remote ?? []).map((r) => r.imdb_id as string).filter((id) => !local.has(id));
          if (stale.length) {
            const { error: d } = await db.from('log_entries').delete().eq('user_id', userId).in('imdb_id', stale);
            if (d) throw d;
          }
          if (entries.length) {
            const { error: u } = await db.from('log_entries').upsert(entries.map((x) => toRow(x, userId)));
            if (u) throw u;
          }
        } else {
          const prev = synced.current;
          const changed = entries.filter((x) => prev.get(x.imdbID) !== x.updatedAt);
          const current = new Set(entries.map((x) => x.imdbID));
          const removed = [...prev.keys()].filter((id) => !current.has(id));
          if (changed.length) {
            const { error: u } = await db.from('log_entries').upsert(changed.map((x) => toRow(x, userId)));
            if (u) throw u;
          }
          if (removed.length) {
            const { error: d } = await db.from('log_entries').delete().eq('user_id', userId).in('imdb_id', removed);
            if (d) throw d;
          }
        }
        synced.current = new Map(entries.map((x) => [x.imdbID, x.updatedAt]));
      } catch {
        // Offline or a server hiccup: do a full mirror on the next attempt.
        synced.current = null;
        setTimeout(() => setRetryTick((n) => n + 1), 30_000);
      } finally {
        running.current = false;
        if (pending.current) {
          pending.current = false;
          setRetryTick((n) => n + 1);
        }
      }
    })();
  }, [entries, userId, retryTick]);
}

export function useAccount() {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount must be used inside AccountProvider');
  return ctx;
}
