import { useState } from 'react';
import { ActivityIndicator, Alert, Share, Text } from 'react-native';

import { colors, haptics, ListGroup, ListRow, type } from '@/design';
import { useAccount } from '@/lib/account';
import { useLog } from '@/lib/store';
import { errorText, supabase } from '@/lib/supabase';

import { applySnapshot, useSyncState, type Snapshot } from './backup';
import { requestBackup } from './cloud-backup';

/** The Backup block of the Settings page: status, recovery code, restore. */
export function SyncSettingsSection() {
  const sync = useSyncState();
  const account = useAccount();
  const { replaceAll } = useLog();
  const [restoring, setRestoring] = useState(false);

  if (!supabase) return null;
  const ready = account.status === 'ready';

  const restore = (code: string) => {
    Alert.alert(
      'Restore Backup?',
      'Your films, profile and friends from that account replace what is on this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: async () => {
            setRestoring(true);
            try {
              const db = supabase!;
              const { data: s } = await db.auth.getSession();
              if (!s.session) {
                const res = await db.auth.signInAnonymously();
                if (res.error) throw res.error;
              }
              const { data, error } = await db.rpc('recover_account', { code });
              if (error) throw error;
              const row = data as { data: Snapshot | null; photo: string | null } | null;
              if (row?.data) await applySnapshot(row.data, row.photo, replaceAll);
              haptics.success();
              account.retry();
              Alert.alert('Welcome Back', 'Your backup is on this phone again.');
            } catch (e) {
              haptics.warning();
              Alert.alert('Couldn\u2019t Restore', errorText(e));
            } finally {
              setRestoring(false);
            }
          },
        },
      ],
    );
  };

  const askForCode = () =>
    Alert.prompt('Restore From Code', 'Enter the recovery code from your old phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Next', onPress: (value?: string) => value?.trim() && restore(value.trim()) },
    ], 'plain-text', '', 'default');

  return (
    <>
      <ListGroup
        header="Backup"
        footer={ready
          ? 'Your films, ratings, reviews and profile are copied to the cloud as you use the app.'
          : 'Add your name in Party to turn on backup.'}
      >
        <ListRow
          title="Cloud Backup"
          trailing={<Text style={[type.subheadline, { color: colors.textSecondary }]}>{statusText(ready, sync)}</Text>}
        />
        {ready ? <ListRow title="Back Up Now" onPress={requestBackup} trailing={sync.phase === 'saving' ? <ActivityIndicator /> : undefined} /> : null}
      </ListGroup>

      <ListGroup
        header="Recovery Code"
        footer="Save this code somewhere safe, like Notes or Passwords. On a new phone, enter it here to get everything back."
      >
        {ready && sync.code ? (
          <ListRow
            title={sync.code}
            subtitle="Tap to save or share"
            onPress={() => Share.share({ message: `My Movie Picker recovery code: ${sync.code}` })}
          />
        ) : null}
        <ListRow
          title="Restore From Code"
          onPress={restoring ? undefined : askForCode}
          trailing={restoring ? <ActivityIndicator /> : undefined}
        />
      </ListGroup>
    </>
  );
}

function statusText(ready: boolean, s: ReturnType<typeof useSyncState>) {
  if (!ready) return 'Off';
  if (s.phase === 'saving') return 'Backing Up\u2026';
  if (s.phase === 'error') return 'Waiting for Connection';
  if (!s.lastBackup) return 'Not Yet';
  return `Backed Up ${ago(s.lastBackup)}`;
}

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'Just Now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
