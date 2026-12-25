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

const snapshotRows = (accountId: string) =>
  app.query(
    `SELECT s.snapshot_date::text AS date, sg.appid, sg.playtime_forever AS minutes
     FROM library_snapshots s LEFT JOIN library_snapshot_games sg ON sg.snapshot_id = s.id
     WHERE s.steam_account_id = $1 ORDER BY 1, 2`,
    [accountId],
  );

const setDate = (iso: string) => vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) });

describe('snapshots', () => {
  test('a same-day collection replaces the snapshot, and earlier days stay untouched', async () => {
    const { id } = await accounts.findOrCreate(ALICE);
    setDate('2026-03-01T23:59:00Z');
    app.steam.owns(ALICE, game(10, 1), game(20, 2));
    await collect.collectOne(id);
    setDate('2026-03-02T00:01:00Z');
    app.steam.owns(ALICE, game(10, 5), game(20, 2));
    await collect.collectOne(id);
    app.steam.owns(ALICE, game(10, 7), game(30, 0));
    await collect.collectOne(id);

    expect(await snapshotRows(id)).toEqual([
      { date: '2026-03-01', appid: 10, minutes: 1 },
      { date: '2026-03-01', appid: 20, minutes: 2 },
      { date: '2026-03-02', appid: 10, minutes: 7 },
      { date: '2026-03-02', appid: 30, minutes: 0 },
    ]);
  });

  test('a valid empty library replaces the same-day snapshot with no games', async () => {
    const { id } = await accounts.findOrCreate(ALICE);
    setDate('2026-03-01T12:00:00Z');
    app.steam.owns(ALICE, game(10, 1));
    await collect.collectOne(id);
    app.steam.owns(ALICE);
    expect(await collect.collectOne(id)).toEqual({ kind: 'success', gameCount: 0 });
    expect(await snapshotRows(id)).toEqual([{ date: '2026-03-01', appid: null, minutes: null }]);
  });

  test.each(['fails', 'isPrivate'] as const)('%s preserves the last snapshot', async (outcome) => {
    const { id } = await accounts.findOrCreate(ALICE);
    app.steam.owns(ALICE, game(10, 1));
    await collect.collectOne(id);
    const before = await snapshotRows(id);
    app.steam[outcome](ALICE);
    await collect.collectOne(id);
    expect(await snapshotRows(id)).toEqual(before);
    expect((await accounts.findById(id))?.lastSyncStatus).toBe(
      outcome === 'fails' ? 'error' : 'unavailable',
    );
  });

  test('a private library never produces an empty snapshot', async () => {
    const { id } = await accounts.findOrCreate(BOB);
    app.steam.isPrivate(BOB);
    expect(await collect.collectOne(id)).toEqual({ kind: 'unavailable' });
    expect(await snapshotRows(id)).toEqual([]);
  });

  test('a failure halfway through saving rolls everything back', async () => {
    const { id } = await accounts.findOrCreate(ALICE);
    app.steam.owns(ALICE, game(10, 1));
    await collect.collectOne(id);
    const before = await snapshotRows(id);
    // The database rejects negative playtime after the previous rows were already deleted.
    app.steam.owns(ALICE, game(20, 2), game(30, -1));

    expect(await collect.collectOne(id)).toEqual({ kind: 'error' });

    expect(await snapshotRows(id)).toEqual(before);
    expect(await app.query('SELECT appid FROM games')).toEqual([{ appid: 10 }]);
    expect((await accounts.findById(id))?.lastSyncStatus).toBe('error');
  });

  test('stores libraries larger than one insert batch', async () => {
    const { id } = await accounts.findOrCreate(ALICE);
    app.steam.owns(ALICE, ...Array.from({ length: 2_500 }, (_, index) => game(index + 1, index)));
    expect(await collect.collectOne(id)).toEqual({ kind: 'success', gameCount: 2_500 });
    expect(await snapshotRows(id)).toHaveLength(2_500);
  });

  test('keeps a known game name when Steam stops sending it', async () => {
    const { id } = await accounts.findOrCreate(ALICE);
    app.steam.owns(ALICE, game(10, 1));
    await collect.collectOne(id);
    app.steam.owns(ALICE, { ...game(10, 1), name: null });
    await collect.collectOne(id);
    expect(await app.query('SELECT name FROM games')).toEqual([{ name: 'Game 10' }]);
  });
});

describe('locking', () => {
  test('one account is never collected twice at the same time', async () => {
    const { id } = await accounts.findOrCreate(ALICE);
    app.steam.owns(ALICE, game(10, 1));
    const started = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    app.steam.onLibraryRequest = () => {
      started.resolve();
      return finish.promise;
    };

    const first = collect.collectOne(id);
    await started.promise;
    expect(await collect.collectOne(id)).toEqual({ kind: 'already_running' });
    finish.resolve();

    expect(await first).toEqual({ kind: 'success', gameCount: 1 });
    expect(app.steam.requestedLibraries).toEqual([ALICE]);
    expect(await collect.collectOne(id)).toEqual({ kind: 'success', gameCount: 1 });
  });

  test('a failed collection releases its lock', async () => {
    const { id } = await accounts.findOrCreate(ALICE);
    app.steam.fails(ALICE);
    await collect.collectOne(id);
    expect(await collect.collectOne(id)).toEqual({ kind: 'error' });
  });

  test('accounts that share games can be collected in parallel', async () => {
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
      const added = await client.post(`/families/${body.id}/members`, { steamId64 });
      memberIds.push(added.body.member.steamAccountId);
    }
    await app.settle();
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
    expect(report).toMatchObject({ attempted: 3, successful: 1, unavailable: 1, errors: 1 });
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
