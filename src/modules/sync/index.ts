/**
 * Sync module: cloud backup of this phone's data (log incl. reviews, profile, settings),
 * auto-restore on a fresh install, and recovery codes for a new phone.
 * Server side: supabase/migrations/002_cloud_backup.sql.
 */
export { CloudBackup, requestBackup } from './cloud-backup';
export { SyncSettingsSection } from './settings-section';
