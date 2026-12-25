import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { game } from '../support/fake-steam.ts';
import { ALICE, type ApiClient, BOB, CAROL, TestApp } from '../support/test-app.ts';

let app: TestApp;
let alice: ApiClient;
beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());
beforeEach(async () => {
  await app.reset();
  alice = await app.signIn(ALICE);
});

const profileOf = (reference: string) =>
  alice.get(`/steam/profile?${new URLSearchParams({ reference })}`);

const availabilityPath = (steamId64: string) => `/steam/accounts/${steamId64}/library-availability`;

test('lists the friends of the signed-in user by name', async () => {
  app.steam.hasFriends(ALICE, CAROL, BOB);
  const { status, body } = await alice.get('/steam/friends');
  expect(status).toBe(200);
  expect(body.kind).toBe('available');
  expect(body.friends).toMatchObject([
    { steamId64: BOB, displayName: 'Player 802' },
    { steamId64: CAROL, displayName: 'Player 803' },
  ]);
});

test('tells a hidden friend list from an empty one', async () => {
  expect((await alice.get('/steam/friends')).body).toEqual({ kind: 'unavailable' });
  app.steam.hasFriends(ALICE);
  expect((await alice.get('/steam/friends')).body).toEqual({ kind: 'available', friends: [] });
});

test('finds an account by link or custom URL name, without storing it', async () => {
  app.steam.customUrls.set('bobby', BOB);
  for (const reference of [
    'bobby',
    'https://steamcommunity.com/id/bobby/',
    `https://steamcommunity.com/profiles/${BOB}`,
    BOB,
  ]) {
    expect(await profileOf(reference)).toMatchObject({ status: 200, body: { steamId64: BOB } });
  }
  expect(await app.query('SELECT 1 FROM steam_accounts WHERE steam_id64 = $1', [BOB])).toEqual([]);
});

test('explains why an account was not found', async () => {
  expect(await profileOf('nobody')).toMatchObject({
    status: 404,
    body: { error: { code: 'STEAM_ACCOUNT_NOT_FOUND' } },
  });
  app.steam.unknownProfiles.add(BOB);
  expect((await profileOf(BOB)).status).toBe(404);
  expect(await profileOf('not a reference')).toMatchObject({
    status: 400,
    body: { error: { code: 'INVALID_ACCOUNT_REFERENCE' } },
  });
  expect((await alice.get('/steam/profile')).status).toBe(400);
});

test('tells whether a library is public, following changes at once', async () => {
  app.steam.owns(BOB, game(10, 60));
  expect(await alice.get(availabilityPath(BOB))).toMatchObject({
    status: 200,
    body: { kind: 'available' },
  });
  app.steam.isPrivate(BOB);
  expect((await alice.get(availabilityPath(BOB))).body).toEqual({ kind: 'unavailable' });
  app.steam.owns(BOB);
  expect((await alice.get(availabilityPath(BOB))).body).toEqual({ kind: 'available' });
  expect(await app.query('SELECT 1 FROM steam_accounts WHERE steam_id64 = $1', [BOB])).toEqual([]);
});

test('rejects an invalid SteamID64 without asking Steam', async () => {
  expect(await alice.get(availabilityPath('123'))).toMatchObject({
    status: 400,
    body: { error: { code: 'INVALID_INPUT' } },
  });
  expect(app.steam.requestedLibraries).toEqual([]);
});

test('says so when Steam does not answer', async () => {
  app.steam.hasFriends(ALICE, BOB);
  app.steam.profilesFail = true;
  app.steam.fails(BOB);
  for (const response of [
    await alice.get('/steam/friends'),
    await profileOf(BOB),
    await alice.get(availabilityPath(BOB)),
  ]) {
    expect(response).toMatchObject({
      status: 503,
      body: { error: { code: 'STEAM_UNAVAILABLE' } },
    });
  }
});

test('requires a session', async () => {
  expect((await app.anonymous().get('/steam/friends')).status).toBe(401);
  expect((await app.anonymous().get(`/steam/profile?reference=${BOB}`)).status).toBe(401);
  expect((await app.anonymous().get(availabilityPath(BOB))).status).toBe(401);
});

test('returns the reviews of the requested games', async () => {
  const review = { appid: 10, label: 'Very Positive', percentPositive: 93, reviewCount: 5 };
  app.steam.reviews = new Map([[10, review]]);
  expect((await alice.get('/steam/reviews?appids=10,20,10')).body).toEqual([review]);
  const tooMany = Array.from({ length: 101 }, (_, index) => index + 1).join(',');
  for (const appids of ['', 'abc', '0', tooMany]) {
    expect((await alice.get(`/steam/reviews?appids=${appids}`)).status).toBe(400);
  }
  app.steam.reviews = null;
  expect((await alice.get('/steam/reviews?appids=10')).status).toBe(503);
  expect((await app.anonymous().get('/steam/reviews?appids=10')).status).toBe(401);
});
