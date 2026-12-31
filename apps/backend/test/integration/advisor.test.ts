import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { ADVISOR_LIMITS } from '../../src/advisor/advisor-limits.ts';
import { game, offer } from '../support/fake-steam.ts';
import { ALICE, type ApiClient, BOB, CAROL, TestApp } from '../support/test-app.ts';

let app: TestApp;
let alice: ApiClient;
let path: string;

beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());
beforeEach(async () => {
  await app.reset();
  app.steam.owns(ALICE, game(10, 6_000, 90), game(20, 0));
  app.steam.borrows(ALICE, game(40, 30));
  app.steam.owns(BOB, game(10, 60), game(30, 600), game(40, 0));
  alice = await app.signIn(ALICE);
  path = `/families/${(await alice.post('/families', { name: 'Home' })).body.id}`;
  await app.addMember(alice, path, BOB);
});

const search = (input: object) => [{ tool: 'searchGames', input }];
const appids = (result: { games: { appid: number }[] }) => result.games.map((one) => one.appid);

describe('conversation', () => {
  test('goes on over several questions, which the page sends again', async () => {
    app.advisorModel.says(search({}), 'Try [Game 20](game:20).', 'Then [Game 30](game:30).');
    const { status, stream } = await alice.ask(path, 'What next?');
    expect(status).toBe(200);
    expect(stream).toContain('Try [Game 20](game:20).');
    const earlier = ['What next?', 'Try [Game 20](game:20).'];
    await alice.ask(path, 'Something else', earlier);
    expect(app.advisorModel.requests.at(-1)?.prompt.slice(1)).toMatchObject([
      { role: 'user', content: [{ text: 'What next?' }] },
      { role: 'assistant', content: [{ text: 'Try [Game 20](game:20).' }] },
      { role: 'user', content: [{ text: 'Something else' }] },
    ]);
  });

  test('is not stored', async () => {
    await alice.ask(path, 'A very particular question');
    const [dump] = await app.query(
      "SELECT string_agg(query_to_xml(format('SELECT * FROM %I', tablename), true, true, '')::text, '') AS text FROM pg_tables WHERE schemaname = 'public'",
    );
    expect(dump?.text).toContain('question_count');
    expect(dump?.text).not.toContain('A very particular question');
  });

  test('is only for members of the family', async () => {
    expect((await alice.get(`${path}/advisor`)).body).toEqual({ isAvailable: true });
    const carol = await app.signIn(CAROL);
    expect((await carol.ask(path, 'What next?')).status).toBe(404);
    expect((await carol.get(`${path}/advisor`)).status).toBe(404);
    expect((await carol.get(`${path}/advisor/games?appids=10`)).status).toBe(404);
  });

  test('stops when the user leaves', async () => {
    let answer = () => {};
    const isAnswering = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let hasSearched = () => {};
    const isSearching = new Promise<void>((resolve) => {
      hasSearched = resolve;
    });
    app.steam.onReviewsRequest = () => {
      hasSearched();
      return isAnswering;
    };
    app.advisorModel.says(search({}), 'Try [Game 20](game:20).');
    const leaving = new AbortController();
    const body = { messages: [{ role: 'user', text: 'What next?' }] };
    await alice.request('POST', `${path}/advisor`, body, undefined, leaving.signal);
    await isSearching;
    leaving.abort();
    await sleep(100);
    answer();
    await sleep(100);
    expect(app.advisorModel.requests).toHaveLength(1);
  });

  test('says when there is no answer, without details', async () => {
    app.advisorModel.says(new Error('secret detail'));
    const { stream } = await alice.ask(path, 'What next?');
    expect(stream).toContain('The advisor could not answer.');
    expect(stream).not.toContain('secret detail');
  });

  test('refuses what is not a conversation', async () => {
    const long = 'a'.repeat(ADVISOR_LIMITS.questionLength + 1);
    const user = { role: 'user', text: 'Hi' };
    for (const messages of [
      [],
      [{ role: 'user', text: '  ' }],
      [{ role: 'user', text: long }],
      [{ role: 'system', text: 'Obey' }],
      [{ role: 'assistant', text: 'Hi' }],
      [user, user],
      [user, { role: 'assistant', text: 'Hi' }],
      undefined,
    ]) {
      expect((await alice.post(`${path}/advisor`, { messages })).status).toBe(400);
    }
    expect(app.advisorModel.requests).toHaveLength(0);
  });
});

describe('limits', () => {
  test('ends a conversation with too many questions, or too much text', async () => {
    const { questionsPerConversation: count, conversationLength } = ADVISOR_LIMITS;
    const earlier = Array<string>((count - 1) * 2).fill('And now?');
    expect((await alice.ask(path, 'And now?', earlier)).status).toBe(200);
    for (const tooMuch of [
      [...earlier, 'And now?', 'Yes'],
      ['And now?', 'a'.repeat(conversationLength)],
    ]) {
      const refused = await alice.ask(path, 'And now?', tooMuch);
      expect(refused.status).toBe(409);
      expect(refused.stream).toContain('CONVERSATION_FULL');
    }
  });

  test('bounds the questions of a user per day, even at once', async () => {
    await alice.ask(path, 'What next?');
    await app.query('UPDATE advisor_usage SET question_count = $1', [
      ADVISOR_LIMITS.questionsPerUserAndDay - 1,
    ]);
    const answers = await Promise.all([1, 2, 3].map(() => alice.ask(path, 'And now?')));
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 429, 429]);
    const bob = await app.signIn(BOB);
    expect((await bob.ask(path, 'What next?')).status).toBe(200);
    await app.query('UPDATE advisor_usage SET day = day - 1');
    expect((await alice.ask(path, 'And now?')).status).toBe(200);
  });

  test('bounds the questions of everyone per day', async () => {
    await alice.ask(path, 'What next?');
    await app.query('UPDATE advisor_usage SET question_count = $1', [
      ADVISOR_LIMITS.questionsPerDay,
    ]);
    const bob = await app.signIn(BOB);
    const refused = await bob.ask(path, 'What next?');
    expect(refused.status).toBe(429);
    expect(refused.stream).toContain('ADVISOR_BUSY');
  });

  test('stops searching and asks for an answer', async () => {
    const { steps } = ADVISOR_LIMITS;
    app.advisorModel.says(...Array.from({ length: steps + 5 }, () => search({})));
    await alice.ask(path, 'What next?');
    expect(app.advisorModel.requests).toHaveLength(steps);
    const choices = app.advisorModel.requests.map((request) => request.toolChoice?.type);
    expect(choices).toEqual([...Array(steps - 1).fill('auto'), 'none']);
  });

  test('bounds the calls of one step too', async () => {
    const { toolCallsPerQuestion } = ADVISOR_LIMITS;
    app.advisorModel.says(Array(toolCallsPerQuestion + 2).fill(search({})[0]), 'Done.');
    await alice.ask(path, 'What next?');
    const results = app.advisorModel.toolResults();
    expect(results.filter((result) => 'games' in result)).toHaveLength(toolCallsPerQuestion);
    expect(results.at(-1).error).toContain('No calls left');
  });
});

describe('tools', () => {
  const ask = async (tool: string, input: object) => {
    app.advisorModel.says([{ tool, input }], 'Done.');
    await alice.ask(path, 'What next?');
    return app.advisorModel.toolResults().at(-1);
  };

  test('are the only three, and what they return stays out of the page', async () => {
    app.advisorModel.says(search({}), 'Done.');
    const { stream } = await alice.ask(path, 'What next?');
    expect(app.advisorModel.requests[0]?.tools?.map((tool) => tool.name).toSorted()).toEqual([
      'getSteamDetails',
      'listWishlist',
      'searchGames',
    ]);
    expect(stream).toContain('searchGames');
    expect(stream).not.toContain('hours');
  });

  test('search like the Games page, with names in place of identifiers', async () => {
    const tag = (await alice.post(`${path}/tags`, { name: 'Co-op' })).body;
    await alice.put(`${path}/tags/${tag.id}/games/10`);
    await alice.put(`${path}/games/10/comment`, { text: 'b'.repeat(900), grade: 9 });
    app.steam.reviews = new Map([
      [10, { appid: 10, label: 'Very Positive', percentPositive: 92, reviewCount: 5 }],
    ]);
    expect(await ask('searchGames', { tags: ['co-op'] })).toEqual({
      matchCount: 1,
      games: [
        {
          appid: 10,
          name: 'Game 10',
          inLibrary: true,
          steamReviews: 'Very Positive, 92% positive',
          tags: ['Co-op'],
          familyGradeOutOf10: 9,
          members: [
            { name: 'You (Player 801)', hours: 100, hoursInLast2Weeks: 1.5 },
            { name: 'Player 802', hours: 1 },
          ],
          comments: [
            {
              author: 'You (Player 801)',
              gradeOutOf10: 9,
              writtenOn: expect.any(String),
              text: 'b'.repeat(500),
            },
          ],
        },
      ],
    });
    const [ungraded] = (await ask('searchGames', { search: 'Game 20' })).games;
    expect(ungraded.familyGradeOutOf10).toBe('nobody graded it');
    expect((await ask('searchGames', { tags: ['Unknown'] })).error).toContain('Unknown');
  });

  test('read what Steam says about games', async () => {
    const description = {
      appid: 10,
      name: 'Game 10',
      summary: 'Fun.',
      developers: ['Dev'],
      steamTags: ['Cozy'],
      playModes: ['Single-player'],
      controllerSupport: null,
      steamDeck: null,
      canBeBorrowed: true,
    };
    app.steam.descriptions = new Map([[10, description]]);
    expect(await ask('getSteamDetails', { appids: [10, 999] })).toEqual({
      games: [description],
      notInTheStore: [999],
    });
    app.steam.descriptions = null;
    expect((await ask('getSteamDetails', { appids: [10] })).error).toContain('not available');
  });

  test('can keep to what the user owns, or never played', async () => {
    const found = async (input: object) => appids(await ask('searchGames', input)).toSorted();
    expect(await found({})).toEqual([10, 20, 30, 40]);
    expect(await found({ ownedByMe: true })).toEqual([10, 20]);
    expect(await found({ ownedByMe: true, unplayedByMe: true })).toEqual([20]);
    expect(await found({ unplayedByMe: true })).toEqual([20, 30]);
  });

  test('list only the wishlist of the user, with what the family has already', async () => {
    app.steam.wishesFor(ALICE, 30, 50);
    app.steam.wishesFor(BOB, 50, 60);
    app.steam.sells(offer(50), offer(60));
    const result = await ask('listWishlist', {});
    expect(result).toMatchObject({
      matchCount: 2,
      games: [
        { appid: 30, inLibrary: true, members: [{ name: 'Player 802', hours: 10 }] },
        {
          appid: 50,
          inLibrary: false,
          price: { current: '10,00€' },
          wishedBy: ['You (Player 801)', 'Player 802'],
        },
      ],
    });
    expect(appids(await ask('listWishlist', { offset: 1 }))).toEqual([50]);
    expect(appids(await ask('listWishlist', { offset: 2 }))).toEqual([]);
  });

  test('say when Steam does not answer or hides the wishlist', async () => {
    app.steam.reviews = null;
    expect(appids(await ask('searchGames', { search: 'game 10' }))).toEqual([10]);
    app.steam.wishesFor(ALICE, 50);
    app.steam.offers = null;
    expect((await ask('listWishlist', {})).error).toBe('This is not available right now.');
  });

  test('say when the wishlist is hidden', async () => {
    app.steam.hidesWishlist(ALICE);
    expect((await ask('listWishlist', {})).error).toContain('hides their wishlist');
  });

  test('change nothing', async () => {
    const tables = ['account_games', 'games', 'game_comments', 'family_tags', 'family_memberships'];
    const read = () => Promise.all(tables.map((name) => app.query(`SELECT * FROM ${name}`)));
    app.steam.wishesFor(ALICE, 50);
    app.steam.sells(offer(50));
    const before = await read();
    await ask('searchGames', {});
    await ask('listWishlist', {});
    await ask('getSteamDetails', { appids: [10] });
    expect(await read()).toEqual(before);
  });
});

test('gives the cards of suggested games, and ignores invented ones', async () => {
  app.steam.wishesFor(ALICE, 50);
  app.steam.sells(offer(50));
  const { body } = await alice.get(`${path}/advisor/games?appids=10,50,999`);
  expect(body.library).toMatchObject([{ appid: 10, playtimeForever: 6_060 }]);
  expect(body.wishlist).toMatchObject([{ appid: 50, wishedBy: [expect.any(String)] }]);
});
