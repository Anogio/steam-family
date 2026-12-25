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

const write = (client: ApiClient, appid: number, text: string, thumbsUp = true) =>
  client.put(`${path}/games/${appid}/note`, { text, thumbsUp });
const listed = async (query = '') => (await alice.get(`${path}/notes${query}`)).body;
const gameNotes = async (appid: number) => (await alice.get(`${path}/library/${appid}`)).body.notes;

test('a note shows its author, on the game and in the list of new notes', async () => {
  expect((await write(bob, 10, '  Great co-op\nwith friends ')).status).toBe(204);
  const note = {
    id: expect.any(String),
    author: { steamId64: BOB, displayName: 'Player 802', avatarUrl: null },
    text: 'Great co-op\nwith friends',
    thumbsUp: true,
    createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
  };
  expect(await gameNotes(10)).toMatchObject([note]);
  expect(await listed()).toMatchObject({
    notes: [{ ...note, game: { appid: 10, name: 'Game 10', iconUrl: null } }],
    noteCount: 1,
  });
});

test('each member has one note per game, which only they can change', async () => {
  await write(bob, 10, 'First');
  await write(alice, 10, 'Mine', false);
  await write(bob, 10, 'Second', false);
  const texts = async () =>
    (await gameNotes(10)).map((note: { text: string; thumbsUp: boolean }) => [
      note.text,
      note.thumbsUp,
    ]);
  expect(await texts()).toEqual([
    ['Mine', false],
    ['Second', false],
  ]);
  expect((await alice.delete(`${path}/games/10/note`)).status).toBe(204);
  expect((await alice.delete(`${path}/games/10/note`)).status).toBe(204);
  expect(await texts()).toEqual([['Second', false]]);
});

test('lists the newest notes first, 20 at a time', async () => {
  const appids = Array.from({ length: 25 }, (_, index) => 100 + index);
  app.steam.owns(ALICE, ...appids.map((appid) => game(appid, 1)));
  await app.runDailyCollection();
  for (const appid of appids) await write(alice, appid, `Note ${appid}`);
  await write(alice, 100, 'Edited notes keep their place');

  const first = await listed();
  const second = await listed('?offset=20');
  expect([first.notes.length, second.notes.length]).toEqual([20, 5]);
  expect([first.noteCount, second.noteCount]).toEqual([25, 25]);
  expect(
    [...first.notes, ...second.notes].map((note: { game: { appid: number } }) => note.game.appid),
  ).toEqual(appids.toReversed());
});

test('the library can show only games with notes', async () => {
  await write(bob, 20, 'Try this');
  const { body } = await alice.get(`${path}/library?annotated=true`);
  expect(body).toMatchObject({ matchCount: 1, gameCount: 2, games: [{ appid: 20 }] });
});

test('rejects incomplete notes and unknown games', async () => {
  const url = `${path}/games/10/note`;
  for (const body of [
    undefined,
    { text: 'No thumb' },
    { thumbsUp: true },
    { text: '  \n', thumbsUp: true },
    { text: '\0', thumbsUp: true },
    { text: 'x'.repeat(501), thumbsUp: true },
    { text: 'Hi', thumbsUp: 'yes' },
  ]) {
    expect((await alice.put(url, body)).status).toBe(400);
  }
  expect((await write(alice, 424242, 'Hi')).status).toBe(404);
  expect(await listed()).toEqual({ notes: [], noteCount: 0 });
});

test('stays in the family it was written for, even after its author leaves', async () => {
  await write(bob, 10, 'Family secret');
  const carol = await app.signIn(CAROL);
  expect((await carol.get(`${path}/notes`)).status).toBe(404);
  expect((await write(carol, 10, 'Intruder')).status).toBe(404);

  const other = `/families/${(await alice.post('/families', { name: 'Other' })).body.id}`;
  expect((await alice.get(`${other}/notes`)).body.notes).toEqual([]);
  expect((await alice.get(`${other}/library/10`)).body.notes).toEqual([]);

  const { body: members } = await alice.get(`${path}/members`);
  await alice.delete(`${path}/members/${members[1].steamAccountId}`);
  expect(await gameNotes(10)).toMatchObject([{ author: { displayName: 'Player 802' } }]);

  expect((await alice.delete(path)).status).toBe(204);
  expect(await app.query('SELECT 1 FROM game_notes')).toHaveLength(0);
});
