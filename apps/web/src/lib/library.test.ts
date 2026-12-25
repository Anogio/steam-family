import { describe, expect, test } from 'vitest';
import type { Game, Member } from './api-types';
import { formatPlaytime } from './format';
import { describeLibrary, filterGames, groupByTag, isPlaytimeKnown } from './library';

function game(appid: number, name: string, playtimeForever: number, tagIds: string[] = []): Game {
  return {
    appid,
    name,
    playtimeForever,
    tagIds,
    iconUrl: null,
    playtime2weeks: null,
    playtimes: [],
  };
}

const games = [
  game(1, 'Portal 2', 100, ['coop', 'puzzle']),
  game(2, 'Among Us', 100, ['coop']),
  game(3, 'Zelda-like', 5),
];
const names = (list: Game[]) => list.map((item) => item.name);

describe('filterGames', () => {
  const all = { search: '', tagIds: [], unplayedBy: null, sort: 'playtime_desc' } as const;

  test('sorts by the playtime of the last two weeks, then by total playtime', () => {
    const played = [
      game(1, 'Old favorite', 900),
      game(2, 'Never', 0),
      { ...game(3, 'New', 40), playtime2weeks: 40 },
      { ...game(4, 'Classic', 500), playtime2weeks: 60 },
    ];
    const sorted = filterGames(played, { ...all, tagIds: [], sort: 'recent_playtime_desc' });
    expect(sorted.map((item) => item.appid)).toEqual([4, 3, 1, 2]);
  });

  test('sorts by playtime, then by name', () => {
    expect(names(filterGames(games, { ...all, tagIds: [] }))).toEqual([
      'Among Us',
      'Portal 2',
      'Zelda-like',
    ]);
  });
  test('requires every selected tag', () => {
    expect(names(filterGames(games, { ...all, tagIds: ['coop', 'puzzle'] }))).toEqual(['Portal 2']);
  });
  test('searches names without regard to case', () => {
    expect(names(filterGames(games, { ...all, tagIds: [], search: ' PORTAL ' }))).toEqual([
      'Portal 2',
    ]);
  });
  test('keeps games that a member never played, including games of others', () => {
    const playtime = (steamAccountId: string, playtimeForever: number, isOwned = true) => ({
      steamAccountId,
      isOwned,
      playtimeForever,
      playtime2weeks: null,
    });
    const owned = [
      { ...game(1, 'Played', 60), playtimes: [playtime('me', 60)] },
      { ...game(2, 'Played by others', 60), playtimes: [playtime('me', 0), playtime('other', 60)] },
      { ...game(3, 'Owned by others', 30), playtimes: [playtime('other', 30)] },
      {
        ...game(4, 'Borrowed', 90),
        playtimes: [playtime('me', 60, false), playtime('other', 30)],
      },
    ];
    expect(names(filterGames(owned, { ...all, tagIds: [], unplayedBy: 'me' }))).toEqual([
      'Played by others',
      'Owned by others',
    ]);
  });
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

test('groupByTag repeats games with several tags and leaves out empty groups', () => {
  const tags = ['coop', 'puzzle', 'unused'].map((id) => ({ id, name: id, gameCount: 0 }));
  const groups = groupByTag(games, tags).map((group) => [group.title, names(group.games)]);
  expect(groups).toEqual([
    ['coop', ['Portal 2', 'Among Us']],
    ['puzzle', ['Portal 2']],
    ['Untagged', ['Zelda-like']],
  ]);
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
    isCollecting: false,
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
      'Collecting library…',
      { libraryState: 'never_collected', lastSyncStatus: null, isCollecting: true, snapshot: null },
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
