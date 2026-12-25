import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { game } from '../support/fake-steam.ts';
import { ALICE, type ApiClient, BOB, CAROL, TestApp } from '../support/test-app.ts';

let app: TestApp;
let client: ApiClient;
let path: string;
let aliceId: string;
let bobId: string;

beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());
beforeEach(async () => {
  await app.reset();
  app.steam.owns(ALICE, game(10, 100, 5), game(20, 30));
  app.steam.owns(BOB, game(10, 50), game(30, 500));
  client = await app.signIn(ALICE);
  path = `/families/${(await client.post('/families', { name: 'Home' })).body.id}`;
  const added = await client.post(`${path}/members`, { steamId64: BOB });
  bobId = added.body.member.steamAccountId;
  aliceId = (await client.get('/auth/me')).body.steamAccountId;
  await app.settle();
});

const appids = (library: { games: { appid: number }[] }) => library.games.map((item) => item.appid);

describe('aggregation', () => {
  test('lists shared games once, with summed and individual playtime', async () => {
    const { body } = await client.get(`${path}/library`);
    expect(appids(body)).toEqual([30, 10, 20]);
    expect(body.games[1]).toEqual({
      appid: 10,
      name: 'Game 10',
      iconUrl: null,
      playtimeForever: 150,
      playtime2weeks: 5,
      playtimes: [
        { steamAccountId: aliceId, isOwned: true, playtimeForever: 100, playtime2weeks: 5 },
        { steamAccountId: bobId, isOwned: true, playtimeForever: 50, playtime2weeks: null },
      ],
      tagIds: [],
    });
    expect(body.games[0].playtime2weeks).toBeNull();
  });

  test('uses only the latest snapshot of each member', async () => {
    await app.query('UPDATE library_snapshots SET snapshot_date = snapshot_date - 1');
    app.steam.owns(BOB, game(10, 60));
    await app.collect(bobId);
    const { body } = await client.get(`${path}/library`);
    expect(appids(body)).toEqual([10, 20]);
    expect(body.games[0].playtimeForever).toBe(160);
    expect((await client.get(`${path}/library/30`)).status).toBe(404);
  });

  test('leaves removed members out', async () => {
    await client.delete(`${path}/members/${bobId}`);
    const { body } = await client.get(`${path}/library`);
    expect(appids(body)).toEqual([10, 20]);
    expect(body.games[0].playtimeForever).toBe(100);
  });

  test('sorts as requested and rejects unknown orders', async () => {
    const sorted = async (sort: string) => client.get(`${path}/library?sort=${sort}`);
    expect(appids((await sorted('recent_playtime_desc')).body)).toEqual([10, 30, 20]);
    expect(appids((await sorted('playtime_asc')).body)).toEqual([20, 10, 30]);
    expect(appids((await sorted('name_asc')).body)).toEqual([10, 20, 30]);
    expect((await sorted('random')).status).toBe(400);
  });

  test('returns one game, named after its AppID when Steam gives no name', async () => {
    app.steam.owns(BOB, { ...game(99, 1), name: null });
    await app.collect(bobId);
    const { body } = await client.get(`${path}/library/99`);
    expect(body).toMatchObject({ appid: 99, name: 'App 99' });
    expect((await client.get(`${path}/library/abc`)).status).toBe(400);
  });
});

describe('borrowed games', () => {
  const memberSnapshot = async (id: string) =>
    (await client.get(`${path}/library`)).body.members.find(
      (member: { steamAccountId: string }) => member.steamAccountId === id,
    ).snapshot;

  test('count like any other playtime, without counting as owned', async () => {
    app.steam.recentlyPlayed(ALICE, game(10, 100, 5), game(30, 40, 7));
    await app.collect(aliceId);
    const { body } = await client.get(`${path}/library/30`);
    expect(body).toMatchObject({ playtimeForever: 540, playtime2weeks: 7 });
    expect(body.playtimes).toEqual([
      { steamAccountId: bobId, isOwned: true, playtimeForever: 500, playtime2weeks: null },
      { steamAccountId: aliceId, isOwned: false, playtimeForever: 40, playtime2weeks: 7 },
    ]);
    expect((await memberSnapshot(aliceId)).gameCount).toBe(2);
  });

  test('keep their playtime after Steam stops listing them', async () => {
    app.steam.recentlyPlayed(ALICE, game(30, 40, 7));
    await app.collect(aliceId);
    app.steam.recentlyPlayed(ALICE);
    await app.query('UPDATE library_snapshots SET snapshot_date = snapshot_date - 1');
    await app.collect(aliceId);
    // A second collection on the same day replaces the snapshot that it reads from.
    await app.collect(aliceId);
    const { body } = await client.get(`${path}/library/30`);
    expect(body).toMatchObject({ playtimeForever: 540, playtime2weeks: null });
  });

  test('are left out when no member owns them', async () => {
    app.steam.recentlyPlayed(ALICE, game(30, 40, 7), game(77, 40, 7));
    await app.collect(aliceId);
    expect(appids((await client.get(`${path}/library`)).body)).toEqual([30, 10, 20]);
    expect((await client.get(`${path}/library/77`)).status).toBe(404);
    await client.delete(`${path}/members/${bobId}`);
    expect(appids((await client.get(`${path}/library`)).body)).toEqual([10, 20]);
  });

  test('come from the full history for the owner of the API key only', async () => {
    const owned = [1, 2, 3, 4, 5].map((appid) => game(appid, appid * 11));
    app.steam.owns(ALICE, ...owned);
    app.steam.keyOwnerPlaytime = [...owned, game(30, 60)];
    await app.collect(aliceId);
    await app.collect(bobId);
    const { body } = await client.get(`${path}/library/30`);
    expect(body.playtimeForever).toBe(560);
    expect((await memberSnapshot(aliceId)).gameCount).toBe(5);
    expect((await memberSnapshot(bobId)).gameCount).toBe(2);
  });

  test('do not prevent a collection when Steam refuses to list them', async () => {
    app.steam.keyOwnerPlaytime = 'failing';
    expect(await app.collect(aliceId)).toEqual({ kind: 'success', gameCount: 2 });
  });
});

describe('unknown is not zero', () => {
  const member = async (id: string) =>
    (await client.get(`${path}/library`)).body.members.find(
      (candidate: { steamAccountId: string }) => candidate.steamAccountId === id,
    );

  test('a member without a snapshot is reported as unknown, not as empty', async () => {
    app.steam.isPrivate(CAROL);
    const added = await client.post(`${path}/members`, { steamId64: CAROL });
    await app.settle();
    expect(await member(added.body.member.steamAccountId)).toMatchObject({
      libraryState: 'unavailable',
      snapshot: null,
    });
  });

  test('a valid empty library is reported as empty', async () => {
    app.steam.owns(CAROL);
    const added = await client.post(`${path}/members`, { steamId64: CAROL });
    await app.settle();
    expect(await member(added.body.member.steamAccountId)).toMatchObject({
      libraryState: 'empty',
      snapshot: { gameCount: 0 },
    });
  });

  test('earlier data stays visible, marked as stale, after a failed attempt', async () => {
    app.steam.fails(BOB);
    expect(await app.collect(bobId)).toEqual({ kind: 'error' });
    expect(await member(bobId)).toMatchObject({
      libraryState: 'stale',
      snapshot: { gameCount: 2 },
    });
    expect(appids((await client.get(`${path}/library`)).body)).toContain(30);
  });

  test('flags members whose games all report zero minutes', async () => {
    expect((await member(bobId)).snapshot.reportsPlaytime).toBe(true);
    app.steam.owns(BOB, game(10, 0), game(30, 0));
    await app.collect(bobId);
    expect((await member(bobId)).snapshot.reportsPlaytime).toBe(false);
  });
});

describe('tags', () => {
  const createTag = async (name: string) => (await client.post(`${path}/tags`, { name })).body.id;

  test('names are unique within a family, whatever their case', async () => {
    const id = await createTag('Co-op');
    const other = await createTag('RPG');
    expect((await client.post(`${path}/tags`, { name: ' CO-OP ' })).status).toBe(409);
    expect((await client.patch(`${path}/tags/${other}`, { name: 'co-op' })).status).toBe(409);
    expect((await client.patch(`${path}/tags/${id}`, { name: 'CO-OP' })).status).toBe(204);
    expect((await client.post(`${path}/tags`, { name: '' })).status).toBe(400);
    expect((await client.post(`${path}/tags`, { name: 'x'.repeat(41) })).status).toBe(400);
  });

  test('a game can carry several tags, and filtering requires all of them', async () => {
    const [coop, rpg] = [await createTag('Co-op'), await createTag('RPG')];
    await client.put(`${path}/tags/${coop}/games/10`);
    await client.put(`${path}/tags/${coop}/games/10`);
    await client.put(`${path}/tags/${rpg}/games/10`);
    await client.put(`${path}/tags/${rpg}/games/20`);

    const filtered = async (tags: string) =>
      appids((await client.get(`${path}/library?tags=${tags}`)).body);
    expect(await filtered(rpg)).toEqual([10, 20]);
    expect(await filtered(`${coop},${rpg}`)).toEqual([10]);
    expect((await client.get(`${path}/library/10`)).body.tagIds).toEqual([coop, rpg]);
    expect((await client.get(`${path}/tags`)).body).toEqual([
      { id: coop, name: 'Co-op', gameCount: 1 },
      { id: rpg, name: 'RPG', gameCount: 2 },
    ]);

    await client.delete(`${path}/tags/${rpg}/games/10`);
    expect((await client.get(`${path}/library/10`)).body.tagIds).toEqual([coop]);
    await client.delete(`${path}/tags/${coop}`);
    expect((await client.get(`${path}/library/10`)).body.tagIds).toEqual([]);
  });

  test('assignments survive while a game is gone from the library', async () => {
    const tag = await createTag('Favorites');
    await client.put(`${path}/tags/${tag}/games/30`);
    app.steam.owns(BOB, game(10, 50));
    await app.collect(bobId);
    expect(appids((await client.get(`${path}/library`)).body)).not.toContain(30);
    app.steam.owns(BOB, game(30, 500));
    await app.collect(bobId);
    expect((await client.get(`${path}/library/30`)).body.tagIds).toEqual([tag]);
  });

  test('do not leak into, or accept changes from, another family', async () => {
    const tag = await createTag('Private joke');
    await client.put(`${path}/tags/${tag}/games/10`);
    const bob = await app.signIn(BOB);
    const other = `/families/${(await bob.post('/families', { name: 'Other' })).body.id}`;

    expect((await bob.get(`${other}/tags`)).body).toEqual([]);
    expect((await bob.get(`${other}/library/10`)).body.tagIds).toEqual([]);
    expect((await bob.get(`${other}/library?tags=${tag}`)).body.games).toEqual([]);
    for (const request of [
      () => bob.patch(`${other}/tags/${tag}`, { name: 'Taken over' }),
      () => bob.delete(`${other}/tags/${tag}`),
      () => bob.put(`${other}/tags/${tag}/games/30`),
      () => bob.delete(`${other}/tags/${tag}/games/10`),
    ]) {
      expect(await request()).toMatchObject({
        status: 404,
        body: { error: { code: 'TAG_NOT_FOUND' } },
      });
    }
    expect((await client.get(`${path}/tags`)).body).toMatchObject([
      { name: 'Private joke', gameCount: 1 },
    ]);
  });

  test('cannot be assigned to a game nobody has ever owned', async () => {
    const tag = await createTag('Co-op');
    expect((await client.put(`${path}/tags/${tag}/games/424242`)).status).toBe(404);
  });
});
