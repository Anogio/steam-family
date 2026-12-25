import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { game } from '../support/fake-steam.ts';
import { ALICE, type ApiClient, BOB, CAROL, TestApp } from '../support/test-app.ts';

let app: TestApp;
let alice: ApiClient;
let bob: ApiClient;
let path: string;

beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());
beforeEach(async () => {
  await app.reset();
  app.steam.owns(ALICE, game(10, 100), game(20, 30));
  alice = await app.signIn(ALICE);
  bob = await app.signIn(BOB);
  path = `/families/${(await alice.post('/families', { name: 'Home' })).body.id}`;
  await app.addMember(alice, path, BOB);
});

const write = (client: ApiClient, appid: number, text: string, grade = 9) =>
  client.put(`${path}/games/${appid}/comment`, { text, grade });
const news = async (familyPath = path) => (await alice.get(`${familyPath}/news`)).body;
const gameComments = async (appid: number) =>
  (await alice.get(`${path}/library/${appid}`)).body.comments;

test('a comment shows its author, on the game and in the news', async () => {
  expect((await write(bob, 10, '  Great co-op\nwith friends ')).status).toBe(204);
  const comment = {
    id: expect.any(String),
    author: { steamId64: BOB, displayName: 'Player 802', avatarUrl: null },
    text: 'Great co-op\nwith friends',
    grade: 9,
    createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
  };
  expect(await gameComments(10)).toMatchObject([comment]);
  expect(await news()).toMatchObject({
    items: [{ kind: 'comment', comment, game: { appid: 10, name: 'Game 10', iconUrl: null } }],
    itemCount: 1,
  });
});

test('each member has one comment per game, which only they can change', async () => {
  await write(bob, 10, 'First');
  await write(alice, 10, 'Mine', 1);
  await write(bob, 10, 'Second', 10);
  const texts = async () =>
    (await gameComments(10)).map((comment: { text: string; grade: number }) => [
      comment.text,
      comment.grade,
    ]);
  expect(await texts()).toEqual([
    ['Mine', 1],
    ['Second', 10],
  ]);
  expect((await alice.delete(`${path}/games/10/comment`)).status).toBe(204);
  expect((await alice.delete(`${path}/games/10/comment`)).status).toBe(204);
  expect(await texts()).toEqual([['Second', 10]]);
});

test('the library can show only games with comments', async () => {
  await write(bob, 20, 'Try this');
  const { body } = await alice.get(`${path}/library?annotated=true`);
  expect(body).toMatchObject({ matchCount: 1, gameCount: 2, games: [{ appid: 20 }] });
});

test('rejects incomplete comments and unknown games', async () => {
  const url = `${path}/games/10/comment`;
  for (const body of [
    undefined,
    { text: 'No grade' },
    { grade: 9 },
    { text: '  \n', grade: 9 },
    { text: '\0', grade: 9 },
    { text: 'x'.repeat(501), grade: 9 },
    { text: 'Hi', grade: '9' },
    { text: 'Hi', grade: 7.5 },
    { text: 'Hi', grade: 0 },
    { text: 'Hi', grade: 11 },
  ]) {
    expect((await alice.put(url, body)).status).toBe(400);
  }
  expect((await write(alice, 424242, 'Hi')).status).toBe(404);
  expect(await news()).toEqual({ items: [], itemCount: 0 });
});

test('stays in the family it was written for, even after its author leaves', async () => {
  await write(bob, 10, 'Family secret');
  const carol = await app.signIn(CAROL);
  expect((await write(carol, 10, 'Intruder')).status).toBe(404);

  const other = `/families/${(await alice.post('/families', { name: 'Other' })).body.id}`;
  expect((await news(other)).items).toEqual([]);
  expect((await alice.get(`${other}/library/10`)).body.comments).toEqual([]);

  const { body: members } = await alice.get(`${path}/members`);
  await alice.delete(`${path}/members/${members[1].steamAccountId}`);
  expect(await gameComments(10)).toMatchObject([{ author: { displayName: 'Player 802' } }]);

  expect((await alice.delete(path)).status).toBe(204);
  expect(await app.query('SELECT 1 FROM game_comments')).toHaveLength(0);
});
