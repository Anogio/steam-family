import type { LibraryState, SyncStatus } from '@steam-family/api-types';

export function deriveLibraryState(
  lastSyncStatus: SyncStatus | null,
  library: { gameCount: number } | null,
): LibraryState {
  if (!library) return lastSyncStatus === 'unavailable' ? 'unavailable' : 'never_collected';
  if (lastSyncStatus === 'unavailable' || lastSyncStatus === 'error') return 'stale';
  return library.gameCount === 0 ? 'empty' : 'collected';
}
