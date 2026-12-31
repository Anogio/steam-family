import { describe, expect, test, vi } from 'vitest';
import { SteamApiError } from '../application/steam-gateway.ts';
import { SteamWebApiGateway } from './steam-web-api.gateway.ts';

const ID = '76561197960435530';

function gatewayAnswering(...answers: (Response | Error)[]) {
  const fetchFn = vi.fn<typeof fetch>(async () => {
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (answer instanceof Error) throw answer;
    if (!answer) throw new Error('No answer left');
    return answer.clone();
  });
  return { fetchFn, gateway: new SteamWebApiGateway('secret-key', fetchFn, async () => {}) };
}

const json = (body: unknown) => Response.json(body);

describe('getLibrary', () => {
  test('maps games and keeps missing values unknown', async () => {
    const { gateway } = gatewayAnswering(
      json({
        response: {
          game_count: 2,
          games: [
            { appid: 10, name: 'A', img_icon_url: 'abc', playtime_forever: 5, playtime_2weeks: 2 },
            { appid: 20, playtime_forever: 0 },
          ],
        },
      }),
    );
    expect(await gateway.getLibrary(ID)).toEqual({
      kind: 'available',
      borrowed: [],
      owned: [
        {
          appid: 10,
          name: 'A',
          iconUrl: 'https://media.steampowered.com/steamcommunity/public/images/apps/10/abc.jpg',
          playtimeForever: 5,
          playtime2weeks: 2,
        },
        { appid: 20, name: null, iconUrl: null, playtimeForever: 0, playtime2weeks: null },
      ],
    });
  });

  test('separates borrowed games, which the count leaves out', async () => {
    const { gateway } = gatewayAnswering(
      json({
        response: {
          game_count: 1,
          games: [
            { appid: 10, playtime_forever: 5 },
            { appid: 20, playtime_forever: 90, family_shared: true },
          ],
        },
      }),
    );
    expect(await gateway.getLibrary(ID)).toMatchObject({
      owned: [{ appid: 10 }],
      borrowed: [{ appid: 20, playtimeForever: 90 }],
    });
  });

  test('tells an empty library from a private one', async () => {
    const empty = gatewayAnswering(json({ response: { game_count: 0 } }));
    expect(await empty.gateway.getLibrary(ID)).toEqual({
      kind: 'available',
      owned: [],
      borrowed: [],
    });

    const hidden = gatewayAnswering(json({ response: {} }));
    expect(await hidden.gateway.getLibrary(ID)).toEqual({ kind: 'unavailable' });
    expect(hidden.fetchFn).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['an empty object', {}],
    [
      'fewer games than announced',
      { response: { game_count: 2, games: [{ appid: 1, playtime_forever: 0 }] } },
    ],
    ['a count without games', { response: { game_count: 3 } }],
    ['games without a count', { response: { games: [] } }],
    ['a game without playtime', { response: { game_count: 1, games: [{ appid: 1 }] } }],
    [
      'duplicate games',
      {
        response: {
          game_count: 2,
          games: [
            { appid: 1, playtime_forever: 0 },
            { appid: 1, playtime_forever: 0 },
          ],
        },
      },
    ],
  ])('rejects %s', async (_label, body) => {
    const { gateway, fetchFn } = gatewayAnswering(json(body));
    await expect(gateway.getLibrary(ID)).rejects.toBeInstanceOf(SteamApiError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  test('rejects a successful response that is not JSON', async () => {
    const { gateway } = gatewayAnswering(new Response('<html>'));
    await expect(gateway.getLibrary(ID)).rejects.toBeInstanceOf(SteamApiError);
  });

  test('retries transient failures', async () => {
    const { gateway, fetchFn } = gatewayAnswering(
      new Response('', { status: 503 }),
      new TypeError('fetch failed'),
      json({ response: { game_count: 0 } }),
    );
    expect(await gateway.getLibrary(ID)).toEqual({ kind: 'available', owned: [], borrowed: [] });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  test('gives up after three attempts', async () => {
    const { gateway, fetchFn } = gatewayAnswering(new Response('', { status: 429 }));
    await expect(gateway.getLibrary(ID)).rejects.toThrow('HTTP 429');
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  test('treats a rejected API key as an error, not as a private library', async () => {
    const { gateway, fetchFn } = gatewayAnswering(new Response('', { status: 401 }));
    await expect(gateway.getLibrary(ID)).rejects.toThrow('HTTP 401');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  test('never puts the API key in the URL', async () => {
    const { gateway, fetchFn } = gatewayAnswering(json({ response: {} }));
    await gateway.getLibrary(ID);
    expect(String(fetchFn.mock.calls[0]?.[0])).not.toContain('secret-key');
  });
});

test('getProfiles requests at most 100 accounts at a time', async () => {
  const { gateway, fetchFn } = gatewayAnswering(json({ response: { players: [] } }));
  await gateway.getProfiles(Array.from({ length: 150 }, () => ID));
  expect(fetchFn).toHaveBeenCalledTimes(2);
});

describe('getFriendIds', () => {
  test('tells a hidden friend list from an empty one', async () => {
    const some = gatewayAnswering(json({ friendslist: { friends: [{ steamid: ID }] } }));
    expect(await some.gateway.getFriendIds(ID)).toEqual({ kind: 'available', steamId64s: [ID] });

    const none = gatewayAnswering(json({ friendslist: { friends: [] } }));
    expect(await none.gateway.getFriendIds(ID)).toEqual({ kind: 'available', steamId64s: [] });

    const hidden = gatewayAnswering(new Response('{}', { status: 401 }));
    expect(await hidden.gateway.getFriendIds(ID)).toEqual({ kind: 'unavailable' });
  });

  test('treats a rejected API key as an error, not as a hidden list', async () => {
    const { gateway } = gatewayAnswering(new Response('', { status: 403 }));
    await expect(gateway.getFriendIds(ID)).rejects.toThrow('HTTP 403');
  });
});

describe('resolveCustomUrl', () => {
  test('returns the matching account, if any', async () => {
    const match = gatewayAnswering(json({ response: { success: 1, steamid: ID } }));
    expect(await match.gateway.resolveCustomUrl('robin')).toBe(ID);

    const none = gatewayAnswering(json({ response: { success: 42, message: 'No match' } }));
    expect(await none.gateway.resolveCustomUrl('robin')).toBeUndefined();
  });

  test('rejects any other answer', async () => {
    const { gateway } = gatewayAnswering(json({ response: { success: 8 } }));
    await expect(gateway.resolveCustomUrl('robin')).rejects.toBeInstanceOf(SteamApiError);
  });
});

test('getReviews leaves out games that Steam has no reviews for', async () => {
  const summary = (review_count: number) => ({
    review_count,
    percent_positive: 93,
    review_score: 8,
    review_score_label: 'Very Positive',
  });
  const { gateway, fetchFn } = gatewayAnswering(
    json({
      response: {
        store_items: [
          { appid: 10, reviews: { summary_filtered: summary(22592) } },
          { appid: 20, reviews: { summary_filtered: summary(0) } },
          { appid: 30 },
          { id: 40, appid: 0, success: 15 },
        ],
      },
    }),
  );
  expect(await gateway.getReviews([10, 20, 30, 40])).toEqual([
    { appid: 10, label: 'Very Positive', percentPositive: 93, reviewCount: 22592 },
  ]);
  const url = new URL(String(fetchFn.mock.calls[0]?.[0]));
  expect(JSON.parse(url.searchParams.get('input_json') ?? '')).toMatchObject({
    ids: [{ appid: 10 }, { appid: 20 }, { appid: 30 }, { appid: 40 }],
    data_request: { include_reviews: true },
  });
});

test('getStoreDetails tells games from demos, builds cover addresses and finds the first release', async () => {
  const assets = {
    asset_url_format: 'steam/apps/10/$' + '{FILENAME}?t=1',
    header: 'abc/header.jpg',
  };
  const { gateway } = gatewayAnswering(
    json({
      response: {
        store_items: [
          {
            appid: 10,
            type: 0,
            assets,
            release: { original_release_date: 1100563200, steam_release_date: 1174521600 },
            best_purchase_option: { packageid: 7 },
          },
          {
            appid: 20,
            type: 1,
            assets: {},
            release: { original_release_date: 0, steam_release_date: 1174521600 },
          },
          { appid: 30, type: 6, release: {}, best_purchase_option: { bundleid: 8 } },
          {
            appid: 40,
            type: 14,
            best_purchase_option: { bundleid: 8 },
            purchase_options: [{ bundleid: 8 }, { packageid: 9 }],
          },
          { id: 50, appid: 0, success: 15 },
        ],
      },
    }),
  );
  const base = 'https://shared.fastly.steamstatic.com/store_item_assets';
  expect(await gateway.getStoreDetails([10, 20, 30, 40, 50], 'quick')).toEqual([
    {
      appid: 10,
      coverUrl: `${base}/steam/apps/10/abc/header.jpg?t=1`,
      isGame: true,
      releaseDate: '2004-11-16',
      packageId: 7,
    },
    { appid: 20, coverUrl: null, isGame: false, releaseDate: '2007-03-22', packageId: null },
    { appid: 30, coverUrl: null, isGame: false, releaseDate: null, packageId: null },
    { appid: 40, coverUrl: null, isGame: true, releaseDate: null, packageId: 9 },
  ]);
});

test('getStoreDetails only outlasts refusals when it is patient', async () => {
  const refusals = () => [1, 2, 3, 4].map(() => new Response('', { status: 429 }));
  const found = json({ response: { store_items: [{ appid: 10 }] } });
  const patient = gatewayAnswering(...refusals(), found);
  expect(await patient.gateway.getStoreDetails([10], 'patient')).toHaveLength(1);
  const quick = gatewayAnswering(...refusals());
  await expect(quick.gateway.getStoreDetails([10], 'quick')).rejects.toThrow('HTTP 429');
  expect(quick.fetchFn).toHaveBeenCalledTimes(2);
});

test('getWishlist tells a private wishlist from an empty one', async () => {
  const answer = (response: unknown, result: string) =>
    Response.json({ response }, { headers: { 'x-eresult': result } });
  const { gateway } = gatewayAnswering(
    answer({ items: [{ appid: 10, priority: 1, date_added: 1 }, { appid: 20 }] }, '1'),
    answer({}, '1'),
    answer({}, '15'),
  );
  expect(await gateway.getWishlist(ID)).toEqual({ kind: 'available', appids: [10, 20] });
  expect(await gateway.getWishlist(ID)).toEqual({ kind: 'available', appids: [] });
  expect(await gateway.getWishlist(ID)).toEqual({ kind: 'unavailable' });
});

test('getStoreDescriptions names tags and categories, and leaves out unknown ones', async () => {
  const item = {
    appid: 10,
    name: 'A',
    basic_info: { short_description: 'Fun.', developers: [{ name: 'Dev' }] },
    tags: [
      { tagid: 1, weight: 5 },
      { tagid: 2, weight: 9 },
      { tagid: 3, weight: 1 },
    ],
    categories: {
      supported_player_categoryids: [2, 38, 999],
      feature_categoryids: [22, 62],
      controller_categoryids: [28],
    },
    platforms: { steam_deck_compat_category: 3 },
  };
  const tags = [
    { tagid: 1, name: 'RPG' },
    { tagid: 2, name: 'Cozy' },
  ];
  const { gateway } = gatewayAnswering(
    json({ response: { store_items: [item, { appid: 20 }, { appid: 0, success: 15 }] } }),
    json({ response: { tags } }),
  );
  expect(await gateway.getStoreDescriptions([10, 20, 30])).toEqual([
    {
      appid: 10,
      name: 'A',
      summary: 'Fun.',
      developers: ['Dev'],
      steamTags: ['Cozy', 'RPG'],
      playModes: ['Single-player', 'Online Co-op'],
      controllerSupport: 'full',
      steamDeck: 'verified',
      canBeBorrowed: true,
    },
    {
      appid: 20,
      name: 'App 20',
      summary: null,
      developers: [],
      steamTags: [],
      playModes: [],
      controllerSupport: null,
      steamDeck: null,
      canBeBorrowed: false,
    },
  ]);
});

describe('getStoreOffers', () => {
  const offerOf = async (item: object) => {
    const { gateway } = gatewayAnswering(
      json({ response: { store_items: [{ appid: 10, name: 'A', type: 0, ...item }] } }),
    );
    return (await gateway.getStoreOffers([10]))[0];
  };

  test('prefers the price of the game alone to that of a bundle', async () => {
    const bundle = {
      bundleid: 8,
      formatted_final_price: '7,02€',
      formatted_original_price: '22,99€',
      discount_pct: 69,
    };
    const alone = {
      packageid: 9,
      formatted_final_price: '7,49€',
      formatted_original_price: '14,99€',
      discount_pct: 50,
      active_discounts: [{ discount_end_date: 1799085600 }],
    };
    expect(
      await offerOf({ best_purchase_option: bundle, purchase_options: [bundle, alone] }),
    ).toMatchObject({
      price: {
        current: '7,49€',
        discount: { percent: 50, original: '14,99€', endsAt: '2027-01-04T18:00:00.000Z' },
        isBundle: false,
      },
    });
    expect(
      await offerOf({ best_purchase_option: bundle, purchase_options: [bundle] }),
    ).toMatchObject({
      price: { current: '7,02€', discount: { percent: 69, endsAt: null }, isBundle: true },
    });
  });

  test('describes games without a discount, free games and extensions', async () => {
    const option = { packageid: 9, formatted_final_price: '32,00€' };
    expect(await offerOf({ type: 4, best_purchase_option: option })).toMatchObject({
      isGame: true,
      isDlc: true,
      price: { current: '32,00€', discount: null, isBundle: false },
    });
    expect(await offerOf({ is_free: true })).toMatchObject({ isFree: true, price: null });
    expect(await offerOf({ type: 10 })).toMatchObject({ isGame: false });
  });

  test.each([
    ['text_tba', undefined, 'To be announced'],
    ['text_comingsoon', undefined, 'Coming soon'],
    ['date_full', 1805205600, 'Mar 16, 2027'],
    ['date_month', 1805205600, 'Mar 2027'],
    ['date_quarter', 1822287600, 'Q3 2027'],
    ['date_year', 1822287600, '2027'],
  ])('says when a game comes out (%s)', async (display, date, expected) => {
    const release = {
      is_coming_soon: true,
      coming_soon_display: display,
      steam_release_date: date,
    };
    expect(await offerOf({ release })).toMatchObject({ comingSoon: expected, releaseDate: null });
  });
});
