import type { LibraryState, SyncStatus } from '@steam-family/api-types';

export function deriveLibraryState(
  lastSyncStatus: SyncStatus | null,
  snapshot: { gameCount: number } | null,
): LibraryState {
  if (!snapshot) return lastSyncStatus === 'unavailable' ? 'unavailable' : 'never_collected';
  if (lastSyncStatus === 'unavailable' || lastSyncStatus === 'error') return 'stale';
  return snapshot.gameCount === 0 ? 'empty' : 'collected';
}
