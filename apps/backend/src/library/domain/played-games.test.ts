import { describe, expect, test } from 'vitest';
import type { SteamGame } from '../../steam/application/steam-gateway.ts';
import { isHistoryOf, mergeLibrary } from './played-games.ts';

const game = (appid: number, playtimeForever: number): SteamGame => ({
  appid,
  name: `Game ${appid}`,
  iconUrl: null,
  playtimeForever,
  playtime2weeks: null,
});
const nothing = { owned: [], recentlyPlayed: [], fullHistory: [], previous: [] };
const minutes = (entries: { appid: number; playtimeForever: number; isOwned: boolean }[]) =>
  entries.map((entry) => [entry.appid, entry.playtimeForever, entry.isOwned]);

describe('mergeLibrary', () => {
  test('keeps the highest playtime known for a borrowed game, and its name', () => {
    const [entry] = mergeLibrary({
      ...nothing,
      recentlyPlayed: [game(1, 20)],
      fullHistory: [{ appid: 1, playtimeForever: 30 }],
      previous: [{ appid: 1, playtimeForever: 10, isOwned: false }],
    });
    expect(entry).toMatchObject({ name: 'Game 1', playtimeForever: 30, isOwned: false });
  });

  test('trusts the owned games over every other source', () => {
    const merged = mergeLibrary({
      ...nothing,
      owned: [game(1, 50)],
      recentlyPlayed: [game(1, 60)],
      previous: [{ appid: 1, playtimeForever: 40, isOwned: false }],
    });
    expect(minutes(merged)).toEqual([[1, 50, true]]);
  });

  test('leaves out games that were never played or are no longer owned', () => {
    const merged = mergeLibrary({
      ...nothing,
      fullHistory: [{ appid: 1, playtimeForever: 0 }],
      previous: [{ appid: 2, playtimeForever: 5, isOwned: true }],
    });
    expect(merged).toEqual([]);
  });

  test('forgets borrowed playtime once the account hides its playtime', () => {
    const previous = [
      { appid: 1, playtimeForever: 5, isOwned: true },
      { appid: 2, playtimeForever: 5, isOwned: false },
    ];
    expect(minutes(mergeLibrary({ ...nothing, owned: [game(1, 0)], previous }))).toEqual([
      [1, 0, true],
    ]);
    expect(minutes(mergeLibrary({ ...nothing, owned: [game(1, 5)], previous }))).toEqual([
      [1, 5, true],
      [2, 5, false],
    ]);
  });
});

describe('isHistoryOf', () => {
  const owned = Array.from({ length: 10 }, (_, index) => game(index + 1, (index + 1) * 7));

  test('recognizes the account, even while it is playing', () => {
    expect(isHistoryOf(owned, owned)).toBe(true);
    expect(isHistoryOf(owned, [game(1, 8), ...owned.slice(1)])).toBe(true);
  });

  test('rejects another account, and too little evidence', () => {
    expect(
      isHistoryOf(
        owned,
        owned.map((item) => game(item.appid, item.playtimeForever + 1)),
      ),
    ).toBe(false);
    expect(isHistoryOf(owned.slice(0, 4), owned)).toBe(false);
    expect(isHistoryOf([], [])).toBe(false);
  });
});
