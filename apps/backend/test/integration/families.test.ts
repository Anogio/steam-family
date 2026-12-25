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
  expect(members[0]).toMatchObject({ steamId64: ALICE, isRegistered: true });
  expect((await client.get('/families')).body).toMatchObject([{ name: 'Home', memberCount: 1 }]);
});

describe('creating a family with members', () => {
  const create = (client: ApiClient, steamId64s: unknown) =>
    client.post('/families', { name: 'Home', steamId64s });

  test('adds everyone before collecting, with the creator first', async () => {
    const client = await app.signIn(ALICE);
    const membersAtFirstCollection = Promise.withResolvers<number>();
    app.steam.onLibraryRequest = async () => {
      const rows = await app.query('SELECT 1 FROM family_memberships');
      membersAtFirstCollection.resolve(rows.length);
    };

    // Listing the creator or the same person twice is harmless.
    const { status, body } = await create(client, [CAROL, BOB, ALICE, BOB]);

    expect(status).toBe(201);
    expect(body).toMatchObject({ name: 'Home', memberCount: 3 });
    expect(await membersAtFirstCollection.promise).toBe(3);
    await app.settle();
    expect(app.steam.requestedLibraries.toSorted()).toEqual([ALICE, BOB, CAROL]);
    const { body: members } = await client.get(`/families/${body.id}/members`);
    expect(members[0].steamId64).toBe(ALICE);
    expect(members).toMatchObject(Array(3).fill({ libraryState: 'empty', isCollecting: false }));
  });

  test('collects a large family completely, a few accounts at a time', async () => {
    const client = await app.signIn(ALICE);
    let running = 0;
    let mostRunning = 0;
    const fourRunning = Promise.withResolvers<void>();
    const steamAnswers = Promise.withResolvers<void>();
    app.steam.onLibraryRequest = async () => {
      mostRunning = Math.max(mostRunning, ++running);
      if (running === 4) fourRunning.resolve();
      await steamAnswers.promise;
      running--;
    };
    const others = Array.from({ length: 20 }, (_, index) =>
      String(76561197960270000n + BigInt(index)),
    );

    const { body } = await create(client, others);
    const { body: members } = await client.get(`/families/${body.id}/members`);
    expect(members.at(-1).isCollecting).toBe(true);
    await fourRunning.promise;
    steamAnswers.resolve();
    await app.settle();

    expect(app.steam.requestedLibraries).toHaveLength(21);
    expect(mostRunning).toBe(4);
  });

  test('creates nothing if one of the accounts is not valid', async () => {
    const client = await app.signIn(ALICE);
    app.steam.unknownProfiles.add(CAROL);
    expect((await create(client, [BOB, CAROL])).status).toBe(404);
    for (const invalid of [[BOB, '123'], [42], 'everyone', Array(51).fill(BOB)]) {
      expect((await create(client, invalid)).status).toBe(400);
    }
    expect((await client.get('/families')).body).toEqual([]);
    expect(await app.query('SELECT 1 FROM steam_accounts')).toHaveLength(1);
  });

  test('works when Steam is down', async () => {
    const client = await app.signIn(ALICE);
    app.steam.profilesFail = true;
    expect(await create(client, [BOB])).toMatchObject({ status: 201, body: { memberCount: 2 } });
  });
});

describe('adding a member', () => {
  const add = async (path: string, client: ApiClient, steamId64 = BOB) =>
    client.post(`${path}/members`, { steamId64 });

  test('creates the account and membership without a user, and collects only that account', async () => {
    const { client, path } = await createFamily();
    await app.settle();
    app.steam.requestedLibraries.length = 0;
    app.steam.owns(BOB, game(10, 60));

    const response = await add(path, client);
    await app.settle();

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      membership: 'created',
      member: { steamId64: BOB, isRegistered: false },
    });
    expect((await client.get(`${path}/members`)).body[1]).toMatchObject({
      libraryState: 'collected',
      isCollecting: false,
      snapshot: { gameCount: 1 },
    });
    expect(app.steam.requestedLibraries).toEqual([BOB]);
    expect(await app.query('SELECT 1 FROM users')).toHaveLength(1);
  });

  test('answers while the library is still being collected', async () => {
    const { client, path } = await createFamily();
    await app.settle();
    const steamAnswers = Promise.withResolvers<void>();
    app.steam.onLibraryRequest = () => steamAnswers.promise;

    const response = await add(path, client);
    expect(response.body.member).toMatchObject({
      isCollecting: true,
      libraryState: 'never_collected',
    });

    steamAnswers.resolve();
    await app.settle();
    expect((await client.get(`${path}/members`)).body[1].isCollecting).toBe(false);
  });

  test('is idempotent and does not collect again', async () => {
    const { client, path } = await createFamily();
    await add(path, client);
    await app.settle();
    app.steam.requestedLibraries.length = 0;

    const response = await add(path, client);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      membership: 'already_member',
      member: { isCollecting: false },
    });
    expect(app.steam.requestedLibraries).toEqual([]);
    expect((await client.get(`${path}/members`)).body).toHaveLength(2);
  });

  test('collects an account known from another family only if its data is out of date', async () => {
    const home = await createFamily(ALICE);
    const other = await createFamily(CAROL);
    await add(home.path, home.client);
    await app.settle();
    app.steam.requestedLibraries.length = 0;

    const added = await add(other.path, other.client);
    expect(added.body.member).toMatchObject({ libraryState: 'empty', isCollecting: false });
    expect(app.steam.requestedLibraries).toEqual([]);

    await other.client.delete(`${other.path}/members/${added.body.member.steamAccountId}`);
    await app.query("UPDATE library_snapshots SET collected_at = collected_at - interval '2 days'");
    await add(other.path, other.client);
    await app.settle();
    expect(app.steam.requestedLibraries).toEqual([BOB]);
  });

  test('keeps the membership when the library is private, without a snapshot', async () => {
    const { client, path } = await createFamily();
    app.steam.isPrivate(BOB);
    expect((await add(path, client)).status).toBe(201);
    await app.settle();
    expect((await client.get(`${path}/members`)).body[1]).toMatchObject({
      libraryState: 'unavailable',
      snapshot: null,
    });
  });

  test('keeps the membership when Steam is down', async () => {
    const { client, path } = await createFamily();
    app.steam.profilesFail = true;
    app.steam.fails(BOB);
    expect((await add(path, client)).status).toBe(201);
    await app.settle();
    expect((await client.get(`${path}/members`)).body[1]).toMatchObject({
      displayName: null,
      libraryState: 'never_collected',
      lastSyncStatus: 'error',
    });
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
  const added = await client.post(`${path}/members`, { steamId64: BOB });

  const bob = await app.signIn(BOB);

  expect((await bob.get('/auth/me')).body.steamAccountId).toBe(added.body.member.steamAccountId);
  expect((await bob.get('/families')).body).toMatchObject([{ id: familyId }]);
  expect(await app.query('SELECT 1 FROM steam_accounts')).toHaveLength(2);
  await app.signIn(BOB);
  expect(await app.query('SELECT 1 FROM users')).toHaveLength(2);
});

describe('removing a member', () => {
  test('keeps the account, its history and its other families', async () => {
    const home = await createFamily(ALICE);
    const other = await createFamily(CAROL);
    const added = await home.client.post(`${home.path}/members`, { steamId64: BOB });
    await other.client.post(`${other.path}/members`, { steamId64: BOB });
    await app.settle();
    const bobId = added.body.member.steamAccountId;

    expect((await home.client.delete(`${home.path}/members/${bobId}`)).status).toBe(204);

    expect((await home.client.get(`${home.path}/members`)).body).toHaveLength(1);
    expect((await other.client.get(`${other.path}/members`)).body).toHaveLength(2);
    const snapshots = 'SELECT 1 FROM library_snapshots WHERE steam_account_id = $1';
    expect(await app.query(snapshots, [bobId])).toHaveLength(1);
    expect((await home.client.delete(`${home.path}/members/${bobId}`)).status).toBe(404);
  });

  test('cannot empty a family, even through concurrent removals', async () => {
    const { client, path, familyId } = await createFamily();
    const added = await client.post(`${path}/members`, { steamId64: BOB });
    const { body: me } = await client.get('/auth/me');
    const repository = app.nest.get(FamiliesRepository);

    const results = await Promise.all([
      repository.removeMember(familyId, me.steamAccountId),
      repository.removeMember(familyId, added.body.member.steamAccountId),
    ]);

    expect(results.sort()).toEqual(['last_member', 'removed']);
  });

  test('a removed member loses access immediately', async () => {
    const { client, path } = await createFamily();
    const added = await client.post(`${path}/members`, { steamId64: BOB });
    const bob = await app.signIn(BOB);
    expect((await bob.get(path)).status).toBe(200);
    await client.delete(`${path}/members/${added.body.member.steamAccountId}`);
    expect((await bob.get(path)).status).toBe(404);
  });
});

test('any member can rename and delete the family, which leaves global data in place', async () => {
  const { client, path } = await createFamily();
  app.steam.owns(BOB, game(10, 60));
  await client.post(`${path}/members`, { steamId64: BOB });
  await app.settle();
  const tag = await client.post(`${path}/tags`, { name: 'Co-op' });
  await client.put(`${path}/tags/${tag.body.id}/games/10`);
  const bob = await app.signIn(BOB);

  expect((await bob.patch(path, { name: '  New   name ' })).body.name).toBe('New name');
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
    (SELECT count(*)::int FROM library_snapshots) AS snapshots`);
  expect(counts).toEqual({
    families: 0,
    memberships: 0,
    tags: 0,
    tag_games: 0,
    accounts: 2,
    users: 2,
    games: 1,
    snapshots: 2,
  });
});

describe('access control', () => {
  test('an outsider cannot use any route of another family', async () => {
    const { client, path } = await createFamily(ALICE);
    app.steam.owns(BOB, game(10, 60));
    const added = await client.post(`${path}/members`, { steamId64: BOB });
    await app.settle();
    const memberPath = `${path}/members/${added.body.member.steamAccountId}`;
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
    expect((await client.get(path)).body).toMatchObject({ name: 'Home', memberCount: 2 });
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
