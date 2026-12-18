import { File, Paths } from 'expo-file-system';
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { supabase } from '@/lib/supabase';
import type { LogEntry } from '@/lib/types';
import { setProfile, type ProfileData } from '@/modules/profile/store';

/**
 * The on-phone keys that make up a backup. Whole raw values are saved, so new fields on
 * log entries (reviews, viewings, director...) ride along with no change here.
 * Add a module's key here when it stores something worth keeping.
 */
const LOG_KEY = 'log:v1';
const PROFILE_KEY = 'profile:v1';
const CODE_KEY = 'sync:recovery-code';
export const BACKED_UP_KEYS = [LOG_KEY, PROFILE_KEY, CODE_KEY, 'my-movies:settings:v1', 'party:local-settings', 'achievements:v1', 'lists:v1', 'lists:settings:v1', 'design:badges:v1', 'home:sections:v1', 'recs:settings:v1', 'find-tonight:settings:v1', 'find-tonight:last:v1'];

/** Photos bigger than this stay on the phone only (keeps the free tier light). */
const MAX_PHOTO_BYTES = 1_500_000;

export type Snapshot = { v: 1; savedAt: string; kv: Record<string, string> };

// ---------------------------------------------------------------------------
// Status shown in Settings
// ---------------------------------------------------------------------------

export type SyncState = {
  phase: 'off' | 'idle' | 'saving' | 'error';
  lastBackup: string | null;
  code: string | null;
};

const STATE_KEY = 'sync:state';
let state: SyncState = (() => {
  try {
    const saved = JSON.parse(Storage.getItemSync(STATE_KEY) ?? '{}');
    return { phase: supabase ? 'idle' : 'off', lastBackup: saved.lastBackup ?? null, code: Storage.getItemSync(CODE_KEY) };
  } catch {
    return { phase: supabase ? 'idle' : 'off', lastBackup: null, code: null };
  }
})();
const listeners = new Set<() => void>();

export function setSyncState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  if ('code' in patch) {
    if (patch.code) Storage.setItemSync(CODE_KEY, patch.code);
    else Storage.removeItemSync(CODE_KEY);
  }
  Storage.setItemSync(STATE_KEY, JSON.stringify({ lastBackup: state.lastBackup }));
  listeners.forEach((fn) => fn());
}

export const getSyncState = () => state;

export function useSyncState() {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    () => state,
  );
}

// ---------------------------------------------------------------------------
// Snapshot in and out
// ---------------------------------------------------------------------------

export function takeSnapshot(): Snapshot {
  const kv: Record<string, string> = {};
  for (const key of BACKED_UP_KEYS) {
    const raw = Storage.getItemSync(key);
    if (raw != null) kv[key] = raw;
  }
  return { v: 1, savedAt: new Date().toISOString(), kv };
}

export function localLogIsEmpty() {
  try {
    return Object.keys(JSON.parse(Storage.getItemSync(LOG_KEY) ?? '{}')).length === 0;
  } catch {
    return true;
  }
}

export function snapshotHasLog(s: Snapshot | null | undefined) {
  try {
    return !!s?.kv?.[LOG_KEY] && Object.keys(JSON.parse(s.kv[LOG_KEY])).length > 0;
  } catch {
    return false;
  }
}

/** Writes a backup onto this phone. The log and profile update live; other settings apply on next launch. */
export async function applySnapshot(
  s: Snapshot,
  photo: string | null,
  replaceLog: (log: Record<string, LogEntry>) => void,
) {
  for (const [key, raw] of Object.entries(s.kv ?? {})) {
    if (key === LOG_KEY || key === PROFILE_KEY) continue;
    Storage.setItemSync(key, raw);
  }
  if (s.kv[LOG_KEY]) replaceLog(JSON.parse(s.kv[LOG_KEY]));
  if (s.kv[PROFILE_KEY]) {
    const profile = JSON.parse(s.kv[PROFILE_KEY]) as ProfileData;
    let photoUri: string | null = null;
    if (photo) {
      try {
        const file = new File(Paths.document, `profile-photo-${Date.now()}.jpg`);
        await file.write(photo, { encoding: 'base64' });
        photoUri = file.uri;
      } catch { /* keep the initial instead */ }
    }
    setProfile({ ...profile, photo: photoUri });
  }
  setSyncState({ code: s.kv[CODE_KEY] ?? state.code, lastBackup: s.savedAt });
}

/** The current photo as base64 if it should be uploaded, or null. */
export async function photoForUpload(uri: string | null): Promise<string | null> {
  if (!uri) return null;
  try {
    const file = new File(uri);
    if (!file.exists || (file.size ?? 0) > MAX_PHOTO_BYTES) return null;
    return await file.base64();
  } catch {
    return null;
  }
}
