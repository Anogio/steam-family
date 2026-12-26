import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { FamiliesRepository } from '../../src/families/families.repository.ts';
import { game } from '../support/fake-steam.ts';
import { ALICE, type ApiClient, BOB, CAROL, TestApp } from '../support/test-app.ts';

let app: TestApp;
beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());
beforeEach(() => app.reset());

async function createFamily(owner = ALICE) {
  const client = await app.signIn(owner);
  const { body } = await client.post('/families', { name: 'Home' });
  return { client, familyId: body.id as string, path: `/families/${body.id}` };
}

test('a first login followed by family creation makes the creator a member', async () => {
  const { client, path } = await createFamily();
  const { body: members } = await client.get(`${path}/members`);
  expect(members).toHaveLength(1);
  expect(members[0]).toMatchObject({ steamId64: ALICE });
  expect((await client.get('/families')).body).toMatchObject([{ name: 'Home' }]);
});

describe('creating a family with members', () => {
  const create = (client: ApiClient, steamId64s: unknown) =>
    client.post('/families', { name: 'Home', steamId64s });

  test('opens it with every library, and the creator first', async () => {
    const client = await app.signIn(ALICE);
    app.steam.owns(ALICE, game(10, 1));
    app.steam.owns(BOB, game(20, 1));

    // Listing the creator or the same person twice is harmless.
    const { status, body } = await create(client, [CAROL, BOB, ALICE, BOB]);

    expect(status).toBe(201);
    const { body: members } = await client.get(`/families/${body.id}/members`);
    expect(members).toMatchObject([
      { steamId64: ALICE, libraryState: 'collected' },
      { steamId64: CAROL, libraryState: 'empty' },
      { steamId64: BOB, libraryState: 'collected' },
    ]);
  });

  test('downloads a few libraries at a time', async () => {
    const client = await app.signIn(ALICE);
    let running = 0;
    let mostRunning = 0;
    app.steam.onLibraryRequest = async () => {
      mostRunning = Math.max(mostRunning, ++running);
      await new Promise((resolve) => setImmediate(resolve));
      running--;
    };
    const others = Array.from({ length: 20 }, (_, index) =>
      String(76561197960270000n + BigInt(index)),
    );
    expect((await create(client, others)).status).toBe(201);
    expect(app.steam.requestedLibraries).toHaveLength(21);
    expect(mostRunning).toBe(4);
  });

  test('creates nothing if one of the accounts is not valid', async () => {
    const client = await app.signIn(ALICE);
    app.steam.unknownProfiles.add(CAROL);
    expect((await create(client, [BOB, CAROL])).status).toBe(404);
    app.steam.unknownProfiles.clear();
    app.steam.isPrivate(CAROL);
    expect(await create(client, [BOB, CAROL])).toMatchObject({
      status: 422,
      body: { error: { code: 'LIBRARY_NOT_PUBLIC' } },
    });
    app.steam.fails(CAROL);
    expect((await create(client, [BOB, CAROL])).status).toBe(503);
    for (const invalid of [[BOB, '123'], [42], 'everyone', Array(51).fill(BOB)]) {
      expect((await create(client, invalid)).status).toBe(400);
    }
    expect((await client.get('/families')).body).toEqual([]);
    expect(await app.query('SELECT 1 FROM steam_accounts')).toHaveLength(1);
  });

  test('lets creators keep their own library private', async () => {
    const client = await app.signIn(ALICE);
    app.steam.isPrivate(ALICE);
    const { status, body } = await create(client, [BOB]);
    expect(status).toBe(201);
    expect((await client.get(`/families/${body.id}/members`)).body[0]).toMatchObject({
      libraryState: 'unavailable',
      library: null,
    });
  });
});

describe('adding a member', () => {
  const add = async (path: string, client: ApiClient, steamId64 = BOB) =>
    client.post(`${path}/members`, { steamId64 });

  test('saves their library at once, without a user', async () => {
    const { client, path } = await createFamily();
    app.steam.requestedLibraries.length = 0;
    app.steam.owns(BOB, game(10, 60));

    expect((await add(path, client)).status).toBe(204);

    expect((await client.get(`${path}/members`)).body[1]).toMatchObject({
      steamId64: BOB,
      displayName: 'Player 802',
      libraryState: 'collected',
      library: { gameCount: 1 },
    });
    expect(app.steam.requestedLibraries).toEqual([BOB]);
    expect(await app.query('SELECT 1 FROM users')).toHaveLength(1);
  });

  test('is idempotent', async () => {
    const { client, path } = await createFamily();
    expect((await add(path, client)).status).toBe(204);
    expect((await add(path, client)).status).toBe(204);
    expect((await client.get(`${path}/members`)).body).toHaveLength(2);
  });

  test('refuses an account whose library cannot be read, and stores nothing', async () => {
    const { client, path } = await createFamily();
    app.steam.isPrivate(BOB);
    expect(await add(path, client)).toMatchObject({
      status: 422,
      body: { error: { code: 'LIBRARY_NOT_PUBLIC' } },
    });
    app.steam.fails(BOB);
    expect(await add(path, client)).toMatchObject({
      status: 503,
      body: { error: { code: 'STEAM_UNAVAILABLE' } },
    });
    expect((await client.get(`${path}/members`)).body).toHaveLength(1);
    expect(await app.query('SELECT 1 FROM steam_accounts')).toHaveLength(1);
  });

  test('rejects malformed and unknown SteamID64s', async () => {
    const { client, path } = await createFamily();
    app.steam.unknownProfiles.add(CAROL);
    expect((await client.post(`${path}/members`, { steamId64: '123' })).status).toBe(400);
    expect((await client.post(`${path}/members`, {})).status).toBe(400);
    expect((await client.post(`${path}/members`)).status).toBe(400);
    expect((await client.post(`${path}/members`, { steamId64: CAROL })).status).toBe(404);
    expect(await app.query('SELECT 1 FROM steam_accounts')).toHaveLength(1);
  });
});

test('an added member who logs in later keeps the same account and sees the family', async () => {
  const { client, path, familyId } = await createFamily();
  const bobId = await app.addMember(client, path, BOB);

  const bob = await app.signIn(BOB);

  expect((await bob.get('/auth/me')).body.steamAccountId).toBe(bobId);
  expect((await bob.get('/families')).body).toMatchObject([{ id: familyId }]);
  expect(await app.query('SELECT 1 FROM steam_accounts')).toHaveLength(2);
  await app.signIn(BOB);
  expect(await app.query('SELECT 1 FROM users')).toHaveLength(2);
});

test('families are listed in the order the user joined them', async () => {
  const older = await createFamily(ALICE);
  const newer = await createFamily(CAROL);
  await app.addMember(newer.client, newer.path, BOB);
  await app.addMember(older.client, older.path, BOB);

  const bob = await app.signIn(BOB);

  expect((await bob.get('/families')).body).toMatchObject([
    { id: newer.familyId },
    { id: older.familyId },
  ]);
});

describe('removing a member', () => {
  test('keeps the account, its history and its other families', async () => {
    const home = await createFamily(ALICE);
    const other = await createFamily(CAROL);
    app.steam.owns(BOB, game(10, 60));
    const bobId = await app.addMember(home.client, home.path, BOB);
    await other.client.post(`${other.path}/members`, { steamId64: BOB });

    expect((await home.client.delete(`${home.path}/members/${bobId}`)).status).toBe(204);

    expect((await home.client.get(`${home.path}/members`)).body).toHaveLength(1);
    expect((await other.client.get(`${other.path}/members`)).body).toHaveLength(2);
    const history = 'SELECT 1 FROM playtime_history WHERE steam_account_id = $1';
    expect(await app.query(history, [bobId])).toHaveLength(1);
    expect((await home.client.delete(`${home.path}/members/${bobId}`)).status).toBe(404);
  });

  test('cannot empty a family, even through concurrent removals', async () => {
    const { client, path, familyId } = await createFamily();
    const bobId = await app.addMember(client, path, BOB);
    const { body: me } = await client.get('/auth/me');
    const repository = app.nest.get(FamiliesRepository);

    const results = await Promise.all([
      repository.removeMember(familyId, me.steamAccountId),
      repository.removeMember(familyId, bobId),
    ]);

    expect(results.sort()).toEqual(['last_member', 'removed']);
  });

  test('a removed member loses access immediately', async () => {
    const { client, path } = await createFamily();
    const bobId = await app.addMember(client, path, BOB);
    const bob = await app.signIn(BOB);
    expect((await bob.get(path)).status).toBe(200);
    await client.delete(`${path}/members/${bobId}`);
    expect((await bob.get(path)).status).toBe(404);
  });
});

test('any member can rename and delete the family, which leaves global data in place', async () => {
  const { client, path } = await createFamily();
  app.steam.owns(BOB, game(10, 60));
  await client.post(`${path}/members`, { steamId64: BOB });
  const tag = await client.post(`${path}/tags`, { name: 'Co-op' });
  await client.put(`${path}/tags/${tag.body.id}/games/10`);
  const bob = await app.signIn(BOB);

  expect((await bob.patch(path, { name: '  New   name ' })).status).toBe(204);
  expect((await bob.get(path)).body.name).toBe('New name');
  expect((await bob.patch(path, { name: '   ' })).status).toBe(400);
  expect((await bob.delete(path)).status).toBe(204);

  const [counts] = await app.query(`SELECT
    (SELECT count(*)::int FROM families) AS families,
    (SELECT count(*)::int FROM family_memberships) AS memberships,
    (SELECT count(*)::int FROM family_tags) AS tags,
    (SELECT count(*)::int FROM family_tag_games) AS tag_games,
    (SELECT count(*)::int FROM steam_accounts) AS accounts,
    (SELECT count(*)::int FROM users) AS users,
    (SELECT count(*)::int FROM games) AS games,
    (SELECT count(*)::int FROM account_games) AS account_games`);
  expect(counts).toEqual({
    families: 0,
    memberships: 0,
    tags: 0,
    tag_games: 0,
    accounts: 2,
    users: 2,
    games: 1,
    account_games: 1,
  });
});

describe('access control', () => {
  test('an outsider cannot use any route of another family', async () => {
    const { client, path } = await createFamily(ALICE);
    app.steam.owns(BOB, game(10, 60));
    const bobId = await app.addMember(client, path, BOB);
    const memberPath = `${path}/members/${bobId}`;
    const tag = await client.post(`${path}/tags`, { name: 'Co-op' });
    const tagPath = `${path}/tags/${tag.body.id}`;
    const { client: outsider } = await createFamily(CAROL);

    const requests: [string, string, unknown?][] = [
      ['GET', path],
      ['PATCH', path, { name: 'Hacked' }],
      ['DELETE', path],
      ['GET', `${path}/members`],
      ['POST', `${path}/members`, { steamId64: CAROL }],
      ['DELETE', memberPath],
      ['GET', `${path}/library`],
      ['GET', `${path}/library/10`],
      ['GET', `${path}/tags`],
      ['POST', `${path}/tags`, { name: 'Hacked' }],
      ['PATCH', tagPath, { name: 'Hacked' }],
      ['DELETE', tagPath],
      ['PUT', `${tagPath}/games/10`],
      ['DELETE', `${tagPath}/games/10`],
    ];
    for (const [method, url, body] of requests) {
      const asOutsider = await outsider.send(method, url, body);
      expect(asOutsider, `${method} ${url}`).toMatchObject({
        status: 404,
        body: { error: { code: 'FAMILY_NOT_FOUND' } },
      });
      expect((await app.anonymous().send(method, url, body)).status, `${method} ${url}`).toBe(401);
    }
    expect((await client.get(path)).body).toMatchObject({ name: 'Home' });
  });

  test('state-changing requests must come from the frontend origin', async () => {
    const { client, path } = await createFamily();
    const origins: Record<string, string>[] = [{}, { origin: 'https://evil.example' }];
    for (const headers of origins) {
      expect((await client.send('DELETE', path, undefined, headers)).status).toBe(403);
    }
    expect((await client.get(path)).status).toBe(200);
  });
});
