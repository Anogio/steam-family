export type SyncStatus = 'success' | 'unavailable' | 'error';

/**
 * What is known about a member's library:
 * - `never_collected`: nothing is known, so ownership is unknown.
 * - `unavailable`: Steam withholds the library and there is no earlier data.
 * - `collected`: the latest attempt succeeded and found games.
 * - `empty`: the latest attempt succeeded and Steam reported no games.
 * - `stale`: earlier data exists, but the latest attempt did not succeed.
 */
export type LibraryState = 'never_collected' | 'unavailable' | 'collected' | 'empty' | 'stale';

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Family members are collected daily, so only accounts nobody tracked lately are out of date. */
export function isSynced(
  lastSyncStatus: SyncStatus | null,
  snapshot: { collectedAt: string } | null,
  now: Date,
): boolean {
  if (!snapshot || lastSyncStatus !== 'success') return false;
  return now.getTime() - Date.parse(snapshot.collectedAt) <= SYNC_INTERVAL_MS;
}

export function deriveLibraryState(
  lastSyncStatus: SyncStatus | null,
  snapshot: { gameCount: number } | null,
): LibraryState {
  if (!snapshot) return lastSyncStatus === 'unavailable' ? 'unavailable' : 'never_collected';
  if (lastSyncStatus === 'unavailable' || lastSyncStatus === 'error') return 'stale';
  return snapshot.gameCount === 0 ? 'empty' : 'collected';
}
