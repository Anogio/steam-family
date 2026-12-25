import { expect, test } from 'vitest';
import { deriveLibraryState, isSynced } from './library-state.ts';

test.each([
  [null, null, 'never_collected'],
  ['error', null, 'never_collected'],
  ['unavailable', null, 'unavailable'],
  ['success', { gameCount: 4 }, 'collected'],
  ['success', { gameCount: 0 }, 'empty'],
  ['error', { gameCount: 4 }, 'stale'],
  ['unavailable', { gameCount: 4 }, 'stale'],
  ['error', { gameCount: 0 }, 'stale'],
] as const)('status %s with snapshot %o is %s', (status, snapshot, expected) => {
  expect(deriveLibraryState(status, snapshot)).toBe(expected);
});

test.each([
  ['success', '2026-03-01T12:00:00.000Z', true],
  ['success', '2026-03-01T11:59:59.999Z', false],
  ['error', '2026-03-02T11:00:00.000Z', false],
  ['unavailable', '2026-03-02T11:00:00.000Z', false],
  [null, null, false],
] as const)('status %s with a snapshot from %s is synced: %s', (status, collectedAt, expected) => {
  const now = new Date('2026-03-02T12:00:00Z');
  expect(isSynced(status, collectedAt && { collectedAt }, now)).toBe(expected);
});
