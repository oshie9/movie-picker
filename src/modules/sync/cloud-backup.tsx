import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useAccount } from '@/lib/account';
import { useLog } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { useProfile } from '@/modules/profile/store';

import {
  applySnapshot, getSyncState, localLogIsEmpty, photoForUpload, setSyncState, snapshotHasLog, takeSnapshot, type Snapshot,
} from './backup';

const DEBOUNCE_MS = 3_000;
const RETRY_MS = 30_000;

const nowRequests = new Set<() => void>();
/** Settings' "Back Up Now". */
export function requestBackup() {
  nowRequests.forEach((fn) => fn());
}

/**
 * Invisible: keeps a cloud copy of this phone's data for the signed-in account.
 * The phone stays the source of truth and works offline. On a fresh install of the
 * same account (empty log, backup on the server) it restores the backup first.
 * Mount once, inside AccountProvider.
 */
export function CloudBackup() {
  const { status, profile } = useAccount();
  const { entries, replaceAll } = useLog();
  const me = useProfile();
  const userId = supabase && status === 'ready' ? profile?.id ?? null : null;

  const [checked, setChecked] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const lastSent = useRef<string | null>(null);
  const lastPhoto = useRef<string | null>(null);
  const saving = useRef(false);

  // First contact for this account: restore if this phone is empty, make a recovery code if needed.
  useEffect(() => {
    if (!supabase || !userId || checked === userId) return;
    const db = supabase;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await db.from('backups').select('data, photo, photo_name').eq('user_id', userId).maybeSingle();
        if (error) throw error;
        if (cancelled) return;
        const remote = data?.data as Snapshot | undefined;
        if (data && localLogIsEmpty() && snapshotHasLog(remote)) {
          await applySnapshot(remote!, data.photo, replaceAll);
        }
        lastPhoto.current = data?.photo_name ?? null;
        lastSent.current = null;
        if (!getSyncState().code) {
          const { data: code, error: e2 } = await db.rpc('create_recovery_code');
          if (e2) throw e2;
          if (typeof code === 'string') setSyncState({ code });
        }
        if (!cancelled) setChecked(userId);
      } catch {
        if (!cancelled) {
          setSyncState({ phase: 'error' });
          setTimeout(() => setTick((n) => n + 1), RETRY_MS);
        }
      }
    })();
    return () => { cancelled = true; };
    // replaceAll is stable; re-run only for a new account or a retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, checked, tick]);

  // Back up a few seconds after any change, when the app goes to the background, or on request.
  useEffect(() => {
    if (!supabase || !userId || checked !== userId) return;
    const db = supabase;

    const save = async () => {
      if (saving.current) return;
      const snapshot = takeSnapshot();
      const key = JSON.stringify(snapshot.kv);
      const photoName = me.photo ? me.photo.split('/').pop() ?? null : null;
      if (key === lastSent.current && photoName === lastPhoto.current) return;
      saving.current = true;
      setSyncState({ phase: 'saving' });
      try {
        const row: Record<string, unknown> = { user_id: userId, data: snapshot, updated_at: snapshot.savedAt };
        if (photoName !== lastPhoto.current) {
          const photo = await photoForUpload(me.photo);
          row.photo = photo;
          row.photo_name = photo ? photoName : null;
        }
        const { error } = await db.from('backups').upsert(row);
        if (error) throw error;
        lastSent.current = key;
        if ('photo_name' in row) lastPhoto.current = photoName;
        setSyncState({ phase: 'idle', lastBackup: snapshot.savedAt });
      } catch {
        setSyncState({ phase: 'error' });
        setTimeout(() => setTick((n) => n + 1), RETRY_MS);
      } finally {
        saving.current = false;
      }
    };

    const timer = setTimeout(save, DEBOUNCE_MS);
    nowRequests.add(save);
    const sub = AppState.addEventListener('change', (s) => s === 'background' && save());
    return () => {
      clearTimeout(timer);
      nowRequests.delete(save);
      sub.remove();
    };
  }, [userId, checked, entries, me, tick]);

  return null;
}
