import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { CollectLibraries } from '../../src/library/application/collect-libraries.ts';
import { exitCodeFor } from '../../src/library/domain/collection-report.ts';
import { SteamAccountsRepository } from '../../src/steam/infrastructure/steam-accounts.repository.ts';
import { game } from '../support/fake-steam.ts';
import { ALICE, BOB, CAROL, TestApp } from '../support/test-app.ts';

let app: TestApp;
let collect: CollectLibraries;
let accounts: SteamAccountsRepository;
beforeAll(async () => {
  app = await TestApp.start();
  collect = app.nest.get(CollectLibraries);
  accounts = app.nest.get(SteamAccountsRepository);
});
afterAll(() => app.stop());
beforeEach(() => app.reset());
afterEach(() => {
  vi.useRealTimers();
});

const historyRows = (accountId: string) =>
  app.query(
    `SELECT date::text, appid, playtime_forever AS minutes
     FROM playtime_history WHERE steam_account_id = $1 ORDER BY 1, 2`,
    [accountId],
  );

/** Each game as [AppID, status, minutes, whether it has a date]. */
const gameRows = async (accountId: string) =>
  (
    await app.query(
      `SELECT appid, status, playtime_forever, added_at IS NOT NULL AS dated
       FROM account_games WHERE steam_account_id = $1 ORDER BY appid`,
      [accountId],
    )
  ).map((row) => [row.appid, row.status, row.playtime_forever, row.dated]);

const setDate = (iso: string) => vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) });

describe('saving a library', () => {
  let id: string;
  beforeEach(async () => {
    ({ id } = await accounts.findOrCreate(ALICE));
  });

  test('dates new games, but not those of the first collection', async () => {
    app.steam.owns(ALICE, game(10, 1), game(20, 2));
    await collect.collectOne(id);
    app.steam.owns(ALICE, game(10, 5), game(20, 2), game(30, 0));
    await collect.collectOne(id);
    expect(await gameRows(id)).toEqual([
      [10, 'owned', 5, false],
      [20, 'owned', 2, false],
      [30, 'owned', 0, true],
    ]);
  });

  test('dates the first game of a library that was empty', async () => {
    app.steam.owns(ALICE);
    expect(await collect.collectOne(id)).toEqual({ kind: 'success', gameCount: 0 });
    app.steam.owns(ALICE, game(10, 0));
    await collect.collectOne(id);
    expect(await gameRows(id)).toEqual([[10, 'owned', 0, true]]);
  });

  test.each(['fails', 'isPrivate'] as const)(
    'a first attempt that %s does not count',
    async (outcome) => {
      app.steam[outcome](ALICE);
      await collect.collectOne(id);
      expect(await gameRows(id)).toEqual([]);
      app.steam.owns(ALICE, game(10, 1));
      await collect.collectOne(id);
      expect(await gameRows(id)).toEqual([[10, 'owned', 1, false]]);
    },
  );

  test('a game that comes back keeps its first date', async () => {
    app.steam.owns(ALICE, game(10, 1));
    await collect.collectOne(id);
    app.steam.owns(ALICE, game(10, 1), game(20, 3));
    await collect.collectOne(id);
    await app.query(`UPDATE account_games SET added_at = '2026-01-01' WHERE appid = 20`);
    app.steam.owns(ALICE);
    await collect.collectOne(id);
    expect(await gameRows(id)).toEqual([
      [10, 'removed', 1, false],
      [20, 'removed', 3, true],
    ]);
    app.steam.owns(ALICE, game(10, 1), game(20, 4));
    await collect.collectOne(id);
    expect(await gameRows(id)).toEqual([
      [10, 'owned', 1, false],
      [20, 'owned', 4, true],
    ]);
    expect(
      await app.query(`SELECT 1 FROM account_games WHERE added_at = '2026-01-01'`),
    ).toHaveLength(1);
  });

  test('borrowed games get a date when they are bought, and leave no trace otherwise', async () => {
    app.steam.owns(ALICE);
    app.steam.borrows(ALICE, game(10, 1), game(20, 2));
    await collect.collectOne(id);
    expect(await gameRows(id)).toEqual([
      [10, 'borrowed', 1, false],
      [20, 'borrowed', 2, false],
    ]);
    app.steam.borrows(ALICE);
    app.steam.owns(ALICE, game(10, 1));
    await collect.collectOne(id);
    expect(await gameRows(id)).toEqual([[10, 'owned', 1, true]]);
  });

  test('keeps one record of playtime per day, from the last collection', async () => {
    setDate('2026-03-01T23:59:00Z');
    app.steam.owns(ALICE, game(10, 1), game(20, 2));
    await collect.collectOne(id);
    setDate('2026-03-02T00:01:00Z');
    app.steam.owns(ALICE, game(10, 5), game(20, 2));
    await collect.collectOne(id);
    app.steam.owns(ALICE, game(10, 7), game(30, 0));
    app.steam.borrows(ALICE, game(40, 9));
    await collect.collectOne(id);
    expect(await historyRows(id)).toEqual([
      { date: '2026-03-01', appid: 10, minutes: 1 },
      { date: '2026-03-01', appid: 20, minutes: 2 },
      { date: '2026-03-02', appid: 10, minutes: 7 },
      { date: '2026-03-02', appid: 40, minutes: 9 },
    ]);
  });

  test.each(['fails', 'isPrivate'] as const)('%s changes nothing', async (outcome) => {
    app.steam.owns(ALICE, game(10, 1));
    await collect.collectOne(id);
    const before = [await gameRows(id), await historyRows(id)];
    app.steam[outcome](ALICE);
    await collect.collectOne(id);
    expect([await gameRows(id), await historyRows(id)]).toEqual(before);
    expect((await accounts.findById(id))?.lastSyncStatus).toBe(
      outcome === 'fails' ? 'error' : 'unavailable',
    );
  });

  test('a failure while saving rolls everything back', async () => {
    // The database rejects negative playtime.
    app.steam.owns(ALICE, game(20, 2), game(30, -1));
    expect(await collect.collectOne(id)).toEqual({ kind: 'error' });
    expect(await gameRows(id)).toEqual([]);
    expect(await app.query('SELECT appid FROM games')).toEqual([]);
    expect(await accounts.findById(id)).toMatchObject({
      lastSyncStatus: 'error',
      libraryCollectedAt: null,
    });
  });

  test('stores libraries larger than one insert batch', async () => {
    app.steam.owns(ALICE, ...Array.from({ length: 2_500 }, (_, index) => game(index + 1, index)));
    expect(await collect.collectOne(id)).toEqual({ kind: 'success', gameCount: 2_500 });
    expect(await gameRows(id)).toHaveLength(2_500);
    expect(await historyRows(id)).toHaveLength(2_499);
  });

  test('keeps a known game name when Steam stops sending it', async () => {
    app.steam.owns(ALICE, game(10, 1));
    await collect.collectOne(id);
    app.steam.owns(ALICE, { ...game(10, 1), name: null });
    await collect.collectOne(id);
    expect(await app.query('SELECT name FROM games')).toEqual([{ name: 'Game 10' }]);
  });
});

describe('concurrent collections', () => {
  test('of the same account count as one first collection', async () => {
    const { id } = await accounts.findOrCreate(ALICE);
    app.steam.owns(ALICE, game(10, 1), game(20, 2));
    const outcomes = await Promise.all(Array.from({ length: 5 }, () => collect.collectOne(id)));
    expect(outcomes).toEqual(Array(5).fill({ kind: 'success', gameCount: 2 }));
    expect(await gameRows(id)).toEqual([
      [10, 'owned', 1, false],
      [20, 'owned', 2, false],
    ]);
  });

  test('of accounts that share games do not block each other', async () => {
    const ids: string[] = [];
    const shared = Array.from({ length: 300 }, (_, index) => game(index + 1, 1));
    for (const [index, steamId] of [ALICE, BOB, CAROL].entries()) {
      ids.push((await accounts.findOrCreate(steamId)).id);
      app.steam.owns(steamId, ...(index % 2 ? shared.toReversed() : shared));
    }
    const outcomes = await Promise.all(ids.map((id) => collect.collectOne(id)));
    expect(outcomes.map((outcome) => outcome.kind)).toEqual(['success', 'success', 'success']);
  });
});

describe('daily collection', () => {
  async function familyOf(owner: string, ...others: string[]) {
    const client = await app.signIn(owner);
    const { body } = await client.post('/families', { name: `Family of ${owner}` });
    const memberIds: string[] = [];
    for (const steamId64 of others) {
      memberIds.push(await app.addMember(client, `/families/${body.id}`, steamId64));
    }
    return { client, path: `/families/${body.id}`, memberIds };
  }

  beforeEach(() => {
    for (const id of [ALICE, BOB, CAROL]) app.steam.owns(id, game(10, 1));
  });

  test('collects an account once however many families it belongs to', async () => {
    await familyOf(ALICE, BOB);
    await familyOf(CAROL, BOB);
    app.steam.requestedLibraries.length = 0;
    expect(await app.runDailyCollection()).toMatchObject({ selected: 3, successful: 3 });
    expect(app.steam.requestedLibraries.toSorted()).toEqual([ALICE, BOB, CAROL]);
  });

  test('skips an account that no longer belongs to any family', async () => {
    const { client, path, memberIds } = await familyOf(ALICE, BOB);
    await client.delete(`${path}/members/${memberIds[0]}`);
    app.steam.requestedLibraries.length = 0;
    expect(await app.runDailyCollection()).toMatchObject({ selected: 1 });
    expect(app.steam.requestedLibraries).toEqual([ALICE]);
  });

  test('continues after a failure and then exits with an error', async () => {
    await familyOf(ALICE, BOB, CAROL);
    app.steam.fails(ALICE);
    app.steam.isPrivate(BOB);
    app.steam.requestedLibraries.length = 0;
    const report = await app.runDailyCollection();
    expect(app.steam.requestedLibraries).toEqual([ALICE, BOB, CAROL]);
    expect(report).toMatchObject({ selected: 3, successful: 1, unavailable: 1, errors: 1 });
    expect(exitCodeFor(report)).toBe(1);
  });

  test('private libraries alone do not cause an error exit', async () => {
    await familyOf(ALICE, BOB);
    app.steam.isPrivate(BOB);
    const report = await app.runDailyCollection();
    expect(report).toMatchObject({ unavailable: 1, errors: 0, unavailableRate: 50 });
    expect(exitCodeFor(report)).toBe(0);
  });

  test('handles having no accounts at all', async () => {
    expect(await app.runDailyCollection()).toMatchObject({ selected: 0, unavailableRate: null });
  });
});
