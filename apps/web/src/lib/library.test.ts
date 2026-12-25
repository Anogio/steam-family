import type { Member } from '@steam-family/api-types';
import { describe, expect, test } from 'vitest';
import { formatPlaytime } from './format';
import { DEFAULT_GAME_QUERY, describeLibrary, gamesPath, isPlaytimeKnown } from './library';

test('gamesPath only names the filters in use', () => {
  expect(gamesPath('f1', DEFAULT_GAME_QUERY)).toBe('/families/f1/library?sort=playtime_desc');
  expect(
    gamesPath('f1', {
      search: 'R&D 100%',
      tagIds: ['a', 'b'],
      untagged: true,
      unplayedByMe: true,
      annotated: true,
      sort: 'name_asc',
    }),
  ).toBe(
    '/families/f1/library?sort=name_asc&search=R%26D+100%25&tags=a%2Cb&untagged=true&unplayedByMe=true&annotated=true',
  );
});

test('playtime is known when it is reported, or when there is nothing to report', () => {
  const snapshot = { collectedAt: '2026-03-01T10:00:00.000Z', gameCount: 2 };
  const known = (libraryState: Member['libraryState'], reportsPlaytime: boolean | null) =>
    isPlaytimeKnown({
      libraryState,
      snapshot: reportsPlaytime === null ? null : { ...snapshot, reportsPlaytime },
    } as Member);
  expect(known('collected', true)).toBe(true);
  expect(known('collected', false)).toBe(false);
  expect(known('unavailable', null)).toBe(false);
  expect(known('empty', false)).toBe(true);
});

describe('describeLibrary', () => {
  const member = (overrides: Partial<Member>): Member => ({
    steamAccountId: 'a',
    steamId64: '76561197960265801',
    displayName: 'Alice',
    avatarUrl: null,
    profileUrl: null,
    lastSyncStatus: 'success',
    libraryState: 'collected',
    snapshot: { collectedAt: '2026-03-01T10:00:00.000Z', gameCount: 2, reportsPlaytime: true },
    ...overrides,
  });
  const snapshot = { collectedAt: '2026-03-01T10:00:00.000Z', gameCount: 2 };

  test.each<[string, Partial<Member>]>([
    ['2 games', {}],
    ['2 games, playtime not shared', { snapshot: { ...snapshot, reportsPlaytime: false } }],
    ['2 games, as of Mar 1, 2026', { libraryState: 'stale' }],
    [
      'Owns no games',
      { libraryState: 'empty', snapshot: { ...snapshot, gameCount: 0, reportsPlaytime: false } },
    ],
    ['Library is private', { libraryState: 'unavailable', snapshot: null }],
    [
      'Collection failed',
      { libraryState: 'never_collected', lastSyncStatus: 'error', snapshot: null },
    ],
    [
      'Not collected yet',
      { libraryState: 'never_collected', lastSyncStatus: null, snapshot: null },
    ],
  ])('%s', (expected, overrides) => {
    expect(describeLibrary(member(overrides))).toBe(expected);
  });
});

test.each([
  [0, '0 min'],
  [59, '59 min'],
  [90, '1.5 h'],
  [93_922, '1,565 h'],
])('formatPlaytime(%i) is %s', (minutes, expected) => {
  expect(formatPlaytime(minutes)).toBe(expected);
});
