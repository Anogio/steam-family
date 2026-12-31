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
  bobId = await app.addMember(client, path, BOB);
  aliceId = (await client.get('/auth/me')).body.steamAccountId;
});

const UNSOLD = { releaseDate: null, packageId: null };

const appids = (library: { games: { appid: number }[] }) => library.games.map((item) => item.appid);

describe('aggregation', () => {
  test('lists shared games once, with summed and individual playtime', async () => {
    const { body } = await client.get(`${path}/library`);
    expect(appids(body)).toEqual([10, 30, 20]);
    expect(body.games[0]).toEqual({
      appid: 10,
      name: 'Game 10',
      iconUrl: null,
      coverUrl: null,
      releaseDate: null,
      installedSize: null,
      playtimeForever: 150,
      playtime2weeks: 5,
      playtimes: [
        { steamAccountId: aliceId, playtimeForever: 100, playtime2weeks: 5 },
        { steamAccountId: bobId, playtimeForever: 50, playtime2weeks: null },
      ],
      tagIds: [],
      comments: [],
      addedAt: null,
    });
    expect(body.games[1].playtime2weeks).toBeNull();
  });

  test('shows what each member has now', async () => {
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
    expect(appids((await sorted('playtime_desc')).body)).toEqual([30, 10, 20]);
    expect(appids((await sorted('recent_playtime_desc')).body)).toEqual([10, 30, 20]);
    expect((await sorted('random')).status).toBe(400);
  });

  test('can start with the games that most members played', async () => {
    app.steam.owns(ALICE, game(10, 1), game(20, 30), game(30, 0), game(40, 2));
    app.steam.owns(BOB, game(10, 1), game(20, 0), game(30, 500), game(40, 1));
    await app.collect(aliceId);
    await app.collect(bobId);
    const { body } = await client.get(`${path}/library?sort=player_count_desc`);
    expect(appids(body)).toEqual([40, 10, 30, 20]);
  });

  test('returns one game, named after its AppID when Steam gives no name', async () => {
    app.steam.owns(BOB, { ...game(99, 1), name: null });
    await app.collect(bobId);
    const { body } = await client.get(`${path}/library/99`);
    expect(body).toMatchObject({ appid: 99, name: 'App 99' });
    expect((await client.get(`${path}/library/abc`)).status).toBe(400);
  });
});

describe('finding games', () => {
  const find = async (query: string) => (await client.get(`${path}/library?${query}`)).body;
  const named = (appid: number, name: string, playtime = 0) => ({ ...game(appid, playtime), name });

  test('searches names, whatever their case, and takes special characters literally', async () => {
    app.steam.owns(ALICE, named(1, 'Portal 2'), named(2, '100% Orange Juice'), named(3, 'Zelda'));
    await app.collect(aliceId);
    expect(appids(await find('search=%20PORTAL%20'))).toEqual([1]);
    expect(appids(await find('search=%25'))).toEqual([2]);
    expect(appids(await find('search=zel%00da'))).toEqual([3]);
    expect(await find('search=_')).toMatchObject({ games: [], matchCount: 0, gameCount: 5 });
  });

  test('keeps the games that the user never played, including games of others', async () => {
    app.steam.owns(ALICE, game(10, 100), game(20, 0));
    app.steam.borrows(ALICE, game(40, 5));
    app.steam.owns(BOB, game(20, 7), game(30, 500), game(40, 0));
    await app.collect(aliceId);
    await app.collect(bobId);
    expect(appids(await find('unplayedByMe=true'))).toEqual([30, 20]);
    expect(appids(await find('unplayedByMe=true&search=20'))).toEqual([20]);
    expect((await client.get(`${path}/library?unplayedByMe=maybe`)).status).toBe(400);
  });

  test('puts first what the user played most, whatever the others played', async () => {
    app.steam.owns(ALICE, game(10, 100), game(20, 300), game(50, 0));
    app.steam.borrows(ALICE, game(40, 200));
    app.steam.owns(BOB, game(10, 900), game(30, 500), game(40, 0));
    await app.collect(aliceId);
    await app.collect(bobId);
    expect(appids(await find('sort=my_playtime_desc'))).toEqual([20, 40, 10, 30, 50]);
  });

  test('keeps the games that the user owns, without those they borrowed', async () => {
    app.steam.owns(ALICE, game(10, 100), game(20, 0));
    app.steam.borrows(ALICE, game(40, 5));
    app.steam.owns(BOB, game(20, 7), game(30, 500), game(40, 0));
    await app.collect(aliceId);
    await app.collect(bobId);
    expect(appids(await find('ownedByMe=true')).toSorted()).toEqual([10, 20]);
    expect(appids(await find('ownedByMe=true&unplayedByMe=true'))).toEqual([20]);
  });

  test('orders names naturally, and uses them to break ties', async () => {
    app.steam.owns(ALICE, named(1, 'Portal 10'), named(2, 'portal 2'), named(3, 'Among Us'));
    app.steam.owns(BOB);
    await app.collect(aliceId);
    await app.collect(bobId);
    for (const sort of [
      'playtime_desc',
      'recent_playtime_desc',
      'grade_desc',
      'added_desc',
      'player_count_desc',
    ]) {
      expect(appids(await find(`sort=${sort}`))).toEqual([3, 2, 1]);
    }
  });

  test('returns 100 games at a time, with counts of all pages', async () => {
    const games = Array.from({ length: 230 }, (_, index) => game(1000 + index, index % 7));
    app.steam.owns(ALICE, ...games);
    app.steam.owns(BOB, game(5000, 90));
    await app.collect(aliceId);
    await app.collect(bobId);

    const pages = [];
    for (const offset of [0, 100, 200, 300]) {
      pages.push(await find(`search=Game%201&offset=${offset}`));
    }
    expect(pages.map((page) => page.games.length)).toEqual([100, 100, 30, 0]);
    expect(new Set(pages.flatMap(appids)).size).toBe(230);
    for (const page of pages) {
      expect(page).toMatchObject({ matchCount: 230, gameCount: 231 });
    }
    for (const offset of ['-1', '1.5', 'x']) {
      expect((await client.get(`${path}/library?offset=${offset}`)).status).toBe(400);
    }
  });

  test('an empty library has no games', async () => {
    app.steam.owns(ALICE);
    app.steam.owns(BOB);
    await app.collect(aliceId);
    await app.collect(bobId);
    expect(await find('')).toEqual({ games: [], matchCount: 0, gameCount: 0 });
  });
});

test('a tag counts the games that the library shows', async () => {
  const { body: tag } = await client.post(`${path}/tags`, { name: 'Co-op' });
  for (const appid of [10, 30]) await client.put(`${path}/tags/${tag.id}/games/${appid}`);
  const counts = async () => [
    (await client.get(`${path}/tags`)).body[0].gameCount,
    (await client.get(`${path}/library?tags=${tag.id}`)).body.matchCount,
  ];
  expect(await counts()).toEqual([2, 2]);
  await client.delete(`${path}/members/${bobId}`);
  expect(await counts()).toEqual([1, 1]);
});

describe('store details', () => {
  test('add covers, and leave demos and tools out', async () => {
    const coverUrl = 'https://example.com/10.jpg';
    app.steam.storeDetails = new Map([
      [10, { appid: 10, coverUrl, isGame: true, ...UNSOLD }],
      [20, { appid: 20, coverUrl: null, isGame: false, ...UNSOLD }],
    ]);
    await app.query('UPDATE games SET store_checked_at = NULL');
    await app.runDailyCollection();
    const { body } = await client.get(`${path}/library?sort=grade_desc`);
    expect(body).toMatchObject({
      games: [
        { appid: 10, coverUrl },
        { appid: 30, coverUrl: null },
      ],
      gameCount: 2,
    });
    expect((await client.get(`${path}/members`)).body[0].library.gameCount).toBe(1);
  });

  test('are asked for once a week, and again after a failure', async () => {
    const details = (coverUrl: string) =>
      new Map([10, 20, 30].map((appid) => [appid, { appid, coverUrl, isGame: true, ...UNSOLD }]));
    const cover = async () => (await client.get(`${path}/library/10`)).body.coverUrl;
    await app.query('UPDATE games SET store_checked_at = now()');
    app.steam.storeDetails = details('new');
    await app.runDailyCollection();
    expect(await cover()).toBeNull();

    await app.query(`UPDATE games SET store_checked_at = now() - interval '8 days'`);
    app.steam.storeDetails = null;
    expect(await app.runDailyCollection()).toMatchObject({ errors: 0 });
    expect(await cover()).toBeNull();
    app.steam.storeDetails = details('new');
    await app.runDailyCollection();
    expect(await cover()).toBe('new');
  });
});

describe('release date and size', () => {
  const details = { appid: 10, coverUrl: null, isGame: true, releaseDate: '2004-11-16' };

  test('come with the daily collection, and outlast failures of Steam', async () => {
    app.steam.storeDetails = new Map([[10, { ...details, packageId: 7 }]]);
    app.steam.installedSizes = new Map([[10, 45_817_288_648]]);
    // Importing the accounts has just asked the store.
    await app.query('UPDATE games SET store_checked_at = NULL');
    await app.runDailyCollection();
    expect(app.steam.requestedSizes).toEqual([
      { appid: 10, packageId: 7 },
      { appid: 20, packageId: null },
      { appid: 30, packageId: null },
    ]);
    const known = { releaseDate: '2004-11-16', installedSize: 45_817_288_648 };
    expect((await client.get(`${path}/library/10`)).body).toMatchObject(known);
    expect((await client.get(`${path}/library/20`)).body.installedSize).toBeNull();

    app.steam.installedSizes = null;
    expect(await app.runDailyCollection()).toMatchObject({ errors: 0 });
    expect((await client.get(`${path}/library/10`)).body).toMatchObject(known);
  });
});

describe('borrowed games', () => {
  const memberLibrary = async (id: string) =>
    (await client.get(`${path}/members`)).body.find(
      (member: { steamAccountId: string }) => member.steamAccountId === id,
    ).library;

  test('count like any other playtime, without counting as owned', async () => {
    app.steam.borrows(ALICE, game(30, 40, 7));
    await app.collect(aliceId);
    const { body } = await client.get(`${path}/library/30`);
    expect(body).toMatchObject({ playtimeForever: 540, playtime2weeks: 7 });
    expect(body.playtimes).toEqual([
      { steamAccountId: bobId, playtimeForever: 500, playtime2weeks: null },
      { steamAccountId: aliceId, playtimeForever: 40, playtime2weeks: 7 },
    ]);
    expect((await memberLibrary(aliceId)).gameCount).toBe(2);
  });

  test('are listed when someone played them, even if no member owns them', async () => {
    app.steam.borrows(ALICE, game(77, 40, 7), game(78, 0));
    await app.collect(aliceId);
    expect(appids((await client.get(`${path}/library`)).body)).toEqual([77, 10, 30, 20]);
  });
});

describe('unknown is not zero', () => {
  const member = async (id: string) =>
    (await client.get(`${path}/members`)).body.find(
      (candidate: { steamAccountId: string }) => candidate.steamAccountId === id,
    );

  test('a member whose library was never read is reported as unknown, not as empty', async () => {
    const carol = await app.signIn(CAROL);
    app.steam.isPrivate(CAROL);
    path = `/families/${(await carol.post('/families', { name: 'Other' })).body.id}`;
    const { body } = await carol.get(`${path}/members`);
    expect(body[0]).toMatchObject({
      libraryState: 'unavailable',
      library: null,
    });
  });

  test('a valid empty library is reported as empty', async () => {
    app.steam.owns(CAROL);
    const carolId = await app.addMember(client, path, CAROL);
    expect(await member(carolId)).toMatchObject({
      libraryState: 'empty',
      library: { gameCount: 0 },
    });
  });

  test('earlier data stays visible, marked as stale, after a failed attempt', async () => {
    app.steam.fails(BOB);
    expect(await app.collect(bobId)).toEqual({ kind: 'error' });
    expect(await member(bobId)).toMatchObject({
      libraryState: 'stale',
      library: { gameCount: 2 },
    });
    expect(appids((await client.get(`${path}/library`)).body)).toContain(30);
  });

  test('flags members whose games all report zero minutes', async () => {
    expect((await member(bobId)).library.reportsPlaytime).toBe(true);
    app.steam.owns(BOB, game(10, 0), game(30, 0));
    await app.collect(bobId);
    expect((await member(bobId)).library.reportsPlaytime).toBe(false);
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
    expect(await filtered('&untagged=true')).toEqual([30]);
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
