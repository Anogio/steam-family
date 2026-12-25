import type { Member } from '@steam-family/api-types';
import { describe, expect, test } from 'vitest';
import { formatPlaytime } from './format';
import {
  describeLibrary,
  gamesPath,
  isPlaytimeKnown,
  libraryParameters,
  parseLibraryState,
  toGameQuery,
} from './library';

const parse = (address: string) => parseLibraryState(new URLSearchParams(address));
const PLAIN = parse('');

test('gamesPath only names the filters in use', () => {
  expect(gamesPath('f1', PLAIN)).toBe('/families/f1/library?sort=recent_playtime_desc');
  expect(
    gamesPath('f1', {
      search: 'R&D 100%',
      tagIds: ['a', 'b'],
      untagged: true,
      unplayedByMe: true,
      commented: true,
      sort: 'name_asc',
    }),
  ).toBe(
    '/families/f1/library?search=R%26D+100%25&tags=a%2Cb&unplayedByMe=true&commented=true&sort=name_asc&untagged=true',
  );
});

describe('the address of the library', () => {
  test('stays plain by default', () => {
    expect(libraryParameters(PLAIN).toString()).toBe('');
  });

  test('keeps every choice', () => {
    const state = {
      search: 'R&D 100%',
      tagIds: ['a', 'b'],
      unplayedByMe: true,
      commented: true,
      sort: 'added_desc' as const,
      groupedByTag: true,
    };
    expect(parse(libraryParameters(state).toString())).toEqual(state);
  });

  test.each([
    'sort=playtime_asc',
    'sort=toString',
    'sort=',
    'tags=,,',
    'search=%20%00',
    'unplayedByMe=maybe',
  ])('ignores %s', (address) => {
    expect(parse(address)).toEqual(PLAIN);
  });

  test('cuts a search that the API would refuse', () => {
    expect(parse(`search=${'a'.repeat(300)}`).search).toHaveLength(200);
  });

  test('drops deleted tags, and "unplayed" when the playtime is unknown', () => {
    const state = parse('tags=gone,kept&unplayedByMe=true');
    const tags = [{ id: 'kept', name: 'Kept', gameCount: 1 }];
    expect(toGameQuery(state, tags, [], 'me')).toMatchObject({
      tagIds: ['kept'],
      unplayedByMe: false,
    });
  });
});

test('playtime is known when it is reported, or when there is nothing to report', () => {
  const library = { collectedAt: '2026-03-01T10:00:00.000Z', gameCount: 2 };
  const known = (libraryState: Member['libraryState'], reportsPlaytime: boolean | null) =>
    isPlaytimeKnown({
      libraryState,
      library: reportsPlaytime === null ? null : { ...library, reportsPlaytime },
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
    library: { collectedAt: '2026-03-01T10:00:00.000Z', gameCount: 2, reportsPlaytime: true },
    ...overrides,
  });
  const library = { collectedAt: '2026-03-01T10:00:00.000Z', gameCount: 2 };

  test.each<[string, Partial<Member>]>([
    ['2 games', {}],
    ['2 games, playtime not shared', { library: { ...library, reportsPlaytime: false } }],
    ['2 games, as of Mar 1, 2026', { libraryState: 'stale' }],
    [
      'Owns no games',
      { libraryState: 'empty', library: { ...library, gameCount: 0, reportsPlaytime: false } },
    ],
    ['Library is private', { libraryState: 'unavailable', library: null }],
    [
      'Collection failed',
      { libraryState: 'never_collected', lastSyncStatus: 'error', library: null },
    ],
    ['Not collected yet', { libraryState: 'never_collected', lastSyncStatus: null, library: null }],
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
