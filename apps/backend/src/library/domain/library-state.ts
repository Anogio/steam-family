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

export function deriveLibraryState(
  lastSyncStatus: SyncStatus | null,
  snapshot: { gameCount: number } | null,
): LibraryState {
  if (!snapshot) return lastSyncStatus === 'unavailable' ? 'unavailable' : 'never_collected';
  if (lastSyncStatus === 'unavailable' || lastSyncStatus === 'error') return 'stale';
  return snapshot.gameCount === 0 ? 'empty' : 'collected';
}
