import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import type { StoreOffer } from '../../src/steam/application/steam-gateway.ts';
import { game, offer } from '../support/fake-steam.ts';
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
  app.steam.owns(BOB, game(20, 0));
  app.steam.borrows(BOB, game(30, 5));
  alice = await app.signIn(ALICE);
  path = `/families/${(await alice.post('/families', { name: 'Home' })).body.id}`;
  await app.addMember(alice, path, BOB);
  [aliceId, bobId] = (await alice.get(`${path}/members`)).body.map(
    (member: { steamAccountId: string }) => member.steamAccountId,
  );
});

const wishlist = async () => (await alice.get(`${path}/wishlist`)).body;
const wishedAppids = async () =>
  (await wishlist()).games.map((wished: { appid: number }) => wished.appid);
const discounted = (percent: number): Partial<StoreOffer> => ({
  price: {
    current: '5,00€',
    discount: { percent, original: '20,00€', endsAt: '2027-01-04T18:00:00.000Z' },
    isBundle: false,
  },
});

test('merges the wishlists of the family, without what is in its library', async () => {
  app.steam.wishesFor(ALICE, 20, 30, 40, 50);
  app.steam.wishesFor(BOB, 10, 40);
  app.steam.sells(...[10, 20, 30, 40, 50].map((appid) => offer(appid)));
  const { games, privateMemberIds } = await wishlist();
  expect(games).toEqual([
    {
      appid: 40,
      name: 'Game 40',
      iconUrl: null,
      coverUrl: null,
      releaseDate: '2020-01-02',
      isDlc: false,
      isFree: false,
      comingSoon: null,
      price: { current: '10,00€', discount: null, isBundle: false },
      reviews: null,
      tagIds: [],
      comments: [],
      wishedBy: [aliceId, bobId],
    },
    expect.objectContaining({ appid: 50, wishedBy: [aliceId] }),
  ]);
  expect(privateMemberIds).toEqual([]);
  // Games in the library are not even looked up.
  expect(app.steam.requestedOffers).toEqual([[40, 50]]);
});

test('starts with the biggest discounts and ends with what cannot be bought', async () => {
  app.steam.wishesFor(ALICE, 41, 42, 43, 44, 45, 46, 47, 48, 49);
  app.steam.sells(
    offer(41, { price: null }),
    offer(42, { price: null, comingSoon: 'Q3 2027', releaseDate: null }),
    offer(43, { price: null, isFree: true }),
    offer(44),
    offer(45, discounted(20)),
    offer(46, discounted(75)),
    offer(47, { isGame: false }),
    offer(48, { ...discounted(20), name: 'A first' }),
  );
  expect(await wishedAppids()).toEqual([46, 48, 45, 44, 43, 42, 41]);
});

test('names the members who hide their wishlist', async () => {
  app.steam.hidesWishlist(BOB);
  expect(await wishlist()).toEqual({ games: [], privateMemberIds: [bobId] });
});

test('asks Steam again only after a while, but not after a failure', async () => {
  app.steam.wishesFor(ALICE, 40);
  app.steam.offers = null;
  expect((await alice.get(`${path}/wishlist`)).status).toBe(503);
  app.steam.sells(offer(40));
  expect(await wishedAppids()).toEqual([40]);
  app.steam.wishesFor(ALICE, 40, 50);
  expect(await wishedAppids()).toEqual([40]);
  expect(app.steam.requestedOffers).toHaveLength(2);
});

test('asks for the offers of a long wishlist in parts', async () => {
  const appids = Array.from({ length: 150 }, (_, index) => 1_000 + index);
  app.steam.wishesFor(ALICE, ...appids);
  app.steam.sells(...appids.map((appid) => offer(appid)));
  expect(await wishedAppids()).toEqual(appids);
  expect(app.steam.requestedOffers.map((batch) => batch.length)).toEqual([100, 50]);
});

test('comments and tags stay on a game once someone buys it', async () => {
  app.steam.wishesFor(ALICE, 40);
  app.steam.sells(offer(40, { coverUrl: 'https://example.com/40.jpg' }));
  const tag = (await alice.post(`${path}/tags`, { name: 'Co-op' })).body;
  expect((await alice.put(`${path}/tags/${tag.id}/games/40`)).status).toBe(204);
  const comment = { text: 'For our next evening together' };
  expect((await alice.put(`${path}/games/40/comment`, comment)).status).toBe(204);

  const annotations = { tagIds: [tag.id], comments: [{ ...comment, grade: null }] };
  expect((await wishlist()).games).toMatchObject([{ appid: 40, ...annotations }]);
  expect((await alice.get(`${path}/library/40`)).status).toBe(404);
  expect((await alice.get(`${path}/news`)).body.items).toMatchObject([
    { kind: 'comment', game: { name: 'Game 40', coverUrl: 'https://example.com/40.jpg' } },
  ]);

  app.steam.owns(BOB, game(20, 0), game(40, 0));
  await app.collect(bobId);
  expect(await wishedAppids()).toEqual([]);
  expect((await alice.get(`${path}/library/40`)).body).toMatchObject(annotations);
});

test('comments and tags need a game that the store knows', async () => {
  app.steam.sells(offer(47, { isGame: false }));
  const tag = (await alice.post(`${path}/tags`, { name: 'Co-op' })).body;
  for (const appid of [47, 99]) {
    expect((await alice.put(`${path}/tags/${tag.id}/games/${appid}`)).status).toBe(404);
    expect((await alice.put(`${path}/games/${appid}/comment`, { text: 'Hi' })).status).toBe(404);
  }
  expect(await app.query('SELECT 1 FROM games WHERE appid IN (47, 99)')).toHaveLength(0);
});

test('is only for members', async () => {
  const carol = await app.signIn(CAROL);
  expect((await carol.get(`${path}/wishlist`)).status).toBe(404);
});
