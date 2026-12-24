import { expect, test } from 'vitest';
import { deriveLibraryState } from './library-state.ts';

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
