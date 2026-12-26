import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { game } from '../support/fake-steam.ts';
import { ALICE, type ApiClient, BOB, CAROL, TestApp } from '../support/test-app.ts';

let app: TestApp;
let alice: ApiClient;
let path: string;
let aliceId: string;
let bobId: string;

beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());
beforeEach(async () => {
  await app.reset();
  app.steam.owns(ALICE, game(10, 100));
  app.steam.owns(BOB, game(20, 5));
  alice = await app.signIn(ALICE);
  path = `/families/${(await alice.post('/families', { name: 'Home' })).body.id}`;
  bobId = await app.addMember(alice, path, BOB);
  aliceId = (await alice.get('/auth/me')).body.steamAccountId;
});

interface NewsItem {
  kind: string;
  date: string;
  member?: { steamId64: string };
  appids?: number[];
  game?: { appid: number };
}
const news = async (familyPath = path) => (await alice.get(`${familyPath}/news`)).body;
const additions = async (familyPath = path) =>
  (await news(familyPath)).items.map((item: NewsItem) => [
    item.member?.steamId64,
    ...(item.appids ?? []),
  ]);

test('the games that members already had are not new', async () => {
  await app.runDailyCollection();
  expect(await news()).toEqual({ items: [], itemCount: 0, games: [] });
});

test('groups the games that a member got on the same day', async () => {
  app.steam.owns(ALICE, game(10, 100), game(32, 0), game(31, 0));
  await app.collect(aliceId);
  app.steam.owns(ALICE, game(10, 100), game(32, 0), game(31, 0), game(33, 0));
  await app.collect(aliceId);
  const page = await news();
  expect(page).toEqual({
    items: [
      {
        kind: 'games_added',
        id: expect.any(String),
        date: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
        member: {
          steamAccountId: aliceId,
          steamId64: ALICE,
          displayName: 'Player 801',
          avatarUrl: null,
        },
        appids: [31, 32, 33],
      },
    ],
    itemCount: 1,
    games: expect.any(Array),
  });
  const { games } = (await alice.get(`${path}/library?search=Game 3`)).body;
  expect(page.games).toHaveLength(3);
  expect(page.games).toEqual(expect.arrayContaining(games));
  await app.query(`UPDATE account_games SET added_at = added_at + '2 days' WHERE appid = 31`);
  expect(await additions()).toEqual([
    [ALICE, 31],
    [ALICE, 32, 33],
  ]);
});

test('a copy of a game that someone has or had is not new to the family', async () => {
  app.steam.owns(BOB);
  await app.collect(bobId);
  app.steam.owns(ALICE, game(10, 100), game(20, 0));
  await app.collect(aliceId);
  expect(await additions()).toEqual([]);
});

test('credits the first member who got a game', async () => {
  app.steam.owns(BOB, game(20, 5), game(30, 0));
  await app.collect(bobId);
  app.steam.owns(ALICE, game(10, 100), game(30, 0));
  await app.collect(aliceId);
  expect(await additions()).toEqual([[BOB, 30]]);
});

test('borrowed games are not new, until someone buys them', async () => {
  app.steam.borrows(ALICE, game(40, 7));
  await app.collect(aliceId);
  expect(await additions()).toEqual([]);
  app.steam.borrows(ALICE);
  app.steam.owns(ALICE, game(10, 100), game(40, 7));
  await app.collect(aliceId);
  expect(await additions()).toEqual([[ALICE, 40]]);
});

test('what someone brings when joining is not new, even if already tracked elsewhere', async () => {
  app.steam.owns(CAROL, game(50, 1));
  const carol = await app.signIn(CAROL);
  const other = `/families/${(await carol.post('/families', { name: 'Other' })).body.id}`;
  app.steam.owns(CAROL, game(50, 1), game(51, 0));
  await app.addMember(carol, other, ALICE);
  const carolId = await app.addMember(alice, path, CAROL);
  expect(await additions()).toEqual([]);

  app.steam.owns(CAROL, game(50, 1), game(51, 0), game(52, 0));
  await app.collect(carolId);
  expect(await additions()).toEqual([[CAROL, 52]]);
  // In their own family, both came after they joined.
  expect(await additions(other)).toEqual([[CAROL, 51, 52]]);
});

test('a first library that could only be read later is not new', async () => {
  app.steam.isPrivate(CAROL);
  const carol = await app.signIn(CAROL);
  const other = `/families/${(await carol.post('/families', { name: 'Other' })).body.id}`;
  app.steam.owns(CAROL, game(50, 1));
  await app.runDailyCollection();
  expect((await carol.get(`${other}/news`)).body.items).toEqual([]);
});

test('mixes comments and added games, newest first, 20 at a time', async () => {
  app.steam.owns(ALICE, game(10, 100), game(30, 0));
  await app.collect(aliceId);
  const appids = Array.from({ length: 21 }, (_, index) => 100 + index);
  app.steam.owns(CAROL, ...appids.map((appid) => game(appid, 1)));
  await app.addMember(alice, path, CAROL);
  for (const appid of appids) {
    await alice.put(`${path}/games/${appid}/comment`, { text: `Comment ${appid}`, grade: 9 });
  }
  await alice.put(`${path}/games/100/comment`, { text: 'Edits keep their place', grade: 3 });

  const first = await news();
  const second = (await alice.get(`${path}/news?offset=20`)).body;
  expect([first.items.length, second.items.length]).toEqual([20, 2]);
  expect([first.itemCount, second.itemCount]).toEqual([22, 22]);
  expect([...first.items, ...second.items].map((item: NewsItem) => item.game?.appid)).toEqual([
    ...appids.toReversed(),
    undefined,
  ]);
  expect((await alice.get(`${path}/news?offset=-1`)).status).toBe(400);
});

test('can show only comments, or only added games', async () => {
  app.steam.owns(ALICE, game(10, 100), game(30, 0));
  await app.collect(aliceId);
  await alice.put(`${path}/games/10/comment`, { text: 'Fun', grade: 8 });
  const { body: comments } = await alice.get(`${path}/news?kind=comment`);
  expect(comments).toMatchObject({
    items: [{ kind: 'comment' }],
    itemCount: 1,
    games: [{ appid: 10 }],
  });
  const { body: added } = await alice.get(`${path}/news?kind=games_added`);
  expect(added).toMatchObject({
    items: [{ kind: 'games_added' }],
    itemCount: 1,
    games: [{ appid: 30 }],
  });
  expect((await alice.get(`${path}/news?kind=other`)).status).toBe(400);
});

test('the library tells when a game was added, and sorts by it', async () => {
  app.steam.owns(ALICE, game(10, 100), game(30, 0));
  await app.collect(aliceId);
  const { games } = (await alice.get(`${path}/library?sort=added_desc`)).body;
  expect(
    games.map(({ appid, addedAt }: { appid: number; addedAt: string | null }) => [
      appid,
      addedAt !== null,
    ]),
  ).toEqual([
    [30, true],
    [10, false],
    [20, false],
  ]);
});

test('a comment outlives the game in the library', async () => {
  await alice.put(`${path}/games/20/comment`, { text: 'Fun', grade: 8 });
  expect(await news()).toMatchObject({
    items: [{ game: { appid: 20 } }],
    games: [{ appid: 20, comments: [{ text: 'Fun' }] }],
  });
  await alice.delete(`${path}/members/${bobId}`);
  expect(await news()).toMatchObject({ items: [{ game: { appid: 20 } }], games: [] });
});

test('is only for members', async () => {
  const carol = await app.signIn(CAROL);
  expect((await carol.get(`${path}/news`)).status).toBe(404);
});
