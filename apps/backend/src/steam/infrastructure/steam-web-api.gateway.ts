import { setTimeout as sleep } from 'node:timers/promises';
import type { GameReviews, Price, SteamProfile } from '@steam-family/api-types';
import { z } from 'zod';
import {
  type FriendIdsResult,
  type LibraryResult,
  type Patience,
  SteamApiError,
  type SteamGame,
  SteamGateway,
  type StoreDescription,
  type StoreDetails,
  type StoreOffer,
  type WishlistResult,
} from '../application/steam-gateway.ts';

const API_URL = 'https://api.steampowered.com';
const ICON_URL = 'https://media.steampowered.com/steamcommunity/public/images/apps';
const STORE_ASSET_URL = 'https://shared.fastly.steamstatic.com/store_item_assets';
/** Steam's own placeholder, not a template of ours. */
const FILENAME_PLACEHOLDER = '$' + '{FILENAME}';
const PROFILES_PER_REQUEST = 100;

const minutes = z.number().int().nonnegative();

const appid = z.number().int().positive();

const gameSchema = z.object({
  appid,
  name: z.string().optional(),
  img_icon_url: z.string().optional(),
  playtime_forever: minutes,
  playtime_2weeks: minutes.optional(),
  family_shared: z.boolean().default(false),
});

const librarySchema = z.object({
  response: z.object({ game_count: minutes.optional(), games: z.array(gameSchema).optional() }),
});

const profilesSchema = z.object({
  response: z.object({
    players: z.array(
      z.object({
        steamid: z.string(),
        personaname: z.string(),
        profileurl: z.string().optional(),
        avatarfull: z.string().optional(),
      }),
    ),
  }),
});

const friendsSchema = z.object({
  friendslist: z.object({ friends: z.array(z.object({ steamid: z.string() })) }),
});

/** An empty wishlist comes without items. */
const wishlistSchema = z.object({
  response: z.object({ items: z.array(z.object({ appid })).default([]) }),
});
/** Steam's code for "access denied", in a header. */
const ACCESS_DENIED = '15';

const DLC_TYPE = 4;
/** What the store calls demos, software and hardware. */
const NOT_GAME_TYPES = new Set([1, 6, 10]);

const purchaseOptionSchema = z.object({
  /** Bundles have no package. */
  packageid: z.number().optional(),
  formatted_final_price: z.string().optional(),
  formatted_original_price: z.string().optional(),
  discount_pct: z.number().optional(),
  /** Set where the law does not allow Steam to call the price a discount. */
  price_cannot_be_displayed_as_discount: z.boolean().optional(),
  active_discounts: z.array(z.object({ discount_end_date: z.number().optional() })).default([]),
});

/** Steam only sends the parts that were asked for. */
const storeItemsSchema = z.object({
  response: z.object({
    store_items: z.array(
      z.object({
        // Zero for games that left the store.
        appid: z.number(),
        name: z.string().optional(),
        type: z.number().optional(),
        is_free: z.boolean().default(false),
        assets: z
          .object({ asset_url_format: z.string().optional(), header: z.string().optional() })
          .optional(),
        release: z
          .object({
            steam_release_date: z.number().optional(),
            // Set for games that came out elsewhere before.
            original_release_date: z.number().optional(),
            is_coming_soon: z.boolean().optional(),
            coming_soon_display: z.string().optional(),
          })
          .optional(),
        reviews: z
          .object({
            summary_filtered: z
              .object({
                review_count: z.number(),
                percent_positive: z.number(),
                review_score_label: z.string(),
              })
              .optional(),
          })
          .optional(),
        basic_info: z
          .object({
            short_description: z.string().optional(),
            developers: z.array(z.object({ name: z.string() })).default([]),
          })
          .optional(),
        tags: z.array(z.object({ tagid: z.number(), weight: z.number() })).default([]),
        categories: z
          .object({
            supported_player_categoryids: z.array(z.number()).default([]),
            feature_categoryids: z.array(z.number()).default([]),
            controller_categoryids: z.array(z.number()).default([]),
          })
          .optional(),
        platforms: z.object({ steam_deck_compat_category: z.number().optional() }).optional(),
        best_purchase_option: purchaseOptionSchema.optional(),
        purchase_options: z.array(purchaseOptionSchema).default([]),
      }),
    ),
  }),
});
type StoreItem = z.infer<typeof storeItemsSchema>['response']['store_items'][number];

const tagListSchema = z.object({
  response: z.object({ tags: z.array(z.object({ tagid: z.number(), name: z.string() })) }),
});
const TAGS_PER_GAME = 10;

/** Steam's categories, by identifier. */
const PLAY_MODES = new Map([
  [2, 'Single-player'],
  [1, 'Multi-player'],
  [20, 'MMO'],
  [49, 'PvP'],
  [36, 'Online PvP'],
  [47, 'LAN PvP'],
  [37, 'Shared/Split Screen PvP'],
  [9, 'Co-op'],
  [38, 'Online Co-op'],
  [48, 'LAN Co-op'],
  [39, 'Shared/Split Screen Co-op'],
  [24, 'Shared/Split Screen'],
  [27, 'Cross-Platform Multiplayer'],
]);
const FULL_CONTROLLER_SUPPORT = 28;
const PARTIAL_CONTROLLER_SUPPORT = 18;
const FAMILY_SHARING = 62;
const STEAM_DECK_SUPPORT = new Map([
  [1, 'unsupported'],
  [2, 'playable'],
  [3, 'verified'],
] as const);

const DETAILS_REQUEST = {
  include_assets: true,
  include_release: true,
  include_all_purchase_options: true,
};
/** Prices depend on it. */
const OFFER_COUNTRY = 'FR';

/** Steam's code for "no match". */
const NO_MATCH = 42;
const customUrlSchema = z.object({
  response: z.union([
    z.object({ success: z.literal(1), steamid: z.string() }),
    z.object({ success: z.literal(NO_MATCH) }),
  ]),
});

interface RequestPolicy {
  timeoutMs: number;
  /** Waits between attempts. Their count is the number of retries. */
  retryDelaysMs: number[];
}

/** Libraries can be large, so they get more time. */
const INTERACTIVE_POLICY: RequestPolicy = { timeoutMs: 3_000, retryDelaysMs: [500] };
const PATIENT_POLICY: RequestPolicy = {
  timeoutMs: 6_000,
  retryDelaysMs: [5_000, 15_000, 30_000, 60_000],
};
const LIBRARY_POLICY: RequestPolicy = { timeoutMs: 6_000, retryDelaysMs: [500, 1_000] };

/** Prices take the store longer than the rest. */
const OFFER_POLICY: RequestPolicy = { timeoutMs: 6_000, retryDelaysMs: [500] };

interface SteamAnswer<T> {
  data: T;
  /** Steam's own status code, which it sends next to HTTP's. */
  result: string | null;
}

class TransientSteamError extends SteamApiError {}
class UnauthorizedSteamError extends SteamApiError {}

export class SteamWebApiGateway extends SteamGateway {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly sleepFn: (ms: number) => Promise<unknown> = sleep,
  ) {
    super();
  }

  async getProfiles(steamId64s: string[]): Promise<SteamProfile[]> {
    const profiles: SteamProfile[] = [];
    for (let start = 0; start < steamId64s.length; start += PROFILES_PER_REQUEST) {
      const batch = steamId64s.slice(start, start + PROFILES_PER_REQUEST);
      const { response } = await this.request(
        '/ISteamUser/GetPlayerSummaries/v2/',
        { steamids: batch.join(',') },
        profilesSchema,
        INTERACTIVE_POLICY,
      );
      for (const player of response.players) {
        profiles.push({
          steamId64: player.steamid,
          displayName: player.personaname,
          avatarUrl: player.avatarfull ?? null,
          profileUrl: player.profileurl ?? null,
        });
      }
    }
    return profiles;
  }

  async getFriendIds(steamId64: string): Promise<FriendIdsResult> {
    try {
      const { friendslist } = await this.request(
        '/ISteamUser/GetFriendList/v1/',
        { steamid: steamId64, relationship: 'friend' },
        friendsSchema,
        INTERACTIVE_POLICY,
      );
      return { kind: 'available', steamId64s: friendslist.friends.map(({ steamid }) => steamid) };
    } catch (error) {
      // Here 401 means a hidden friend list. Steam answers 403 to an invalid key.
      if (error instanceof UnauthorizedSteamError) return { kind: 'unavailable' };
      throw error;
    }
  }

  async resolveCustomUrl(name: string): Promise<string | undefined> {
    const { response } = await this.request(
      '/ISteamUser/ResolveVanityURL/v1/',
      { vanityurl: name },
      customUrlSchema,
      INTERACTIVE_POLICY,
    );
    return response.success === NO_MATCH ? undefined : response.steamid;
  }

  async getLibrary(steamId64: string): Promise<LibraryResult> {
    const { response } = await this.request(
      '/IPlayerService/GetOwnedGames/v1/',
      {
        steamid: steamId64,
        include_appinfo: 'true',
        include_played_free_games: 'true',
        // By default Steam silently leaves out games it has not vetted yet.
        skip_unvetted_apps: 'false',
        // Undocumented. Adds the games played through family sharing.
        include_family_licenses: 'true',
      },
      librarySchema,
      LIBRARY_POLICY,
    );

    // Steam answers a private library with an empty object, and an empty one with a zero count.
    if (response.game_count === undefined) {
      if (response.games === undefined) return { kind: 'unavailable' };
      throw new SteamApiError('Steam returned games without a count');
    }
    const games = response.games ?? [];
    const uniqueAppids = new Set(games.map((game) => game.appid));
    const owned = games.filter((game) => !game.family_shared);
    // The count leaves out borrowed games.
    if (owned.length !== response.game_count || uniqueAppids.size !== games.length) {
      throw new SteamApiError('Steam returned an incomplete library');
    }
    const borrowed = games.filter((game) => game.family_shared);
    return {
      kind: 'available',
      owned: owned.map(toSteamGame),
      borrowed: borrowed.map(toSteamGame),
    };
  }

  async getWishlist(steamId64: string): Promise<WishlistResult> {
    const { data, result } = await this.requestAnswer(
      '/IWishlistService/GetWishlist/v1/',
      { steamid: steamId64 },
      wishlistSchema,
      INTERACTIVE_POLICY,
    );
    // Without this code, a private wishlist would look like an empty one.
    if (result === ACCESS_DENIED) return { kind: 'unavailable' };
    return { kind: 'available', appids: data.response.items.map((item) => item.appid) };
  }

  async getStoreDetails(appids: number[], patience: Patience): Promise<StoreDetails[]> {
    const items = await this.requestStoreItems(
      appids,
      DETAILS_REQUEST,
      patience === 'patient' ? PATIENT_POLICY : INTERACTIVE_POLICY,
    );
    return items.map(toStoreDetails);
  }

  async getStoreOffers(appids: number[]): Promise<StoreOffer[]> {
    const items = await this.requestStoreItems(
      appids,
      { ...DETAILS_REQUEST, include_reviews: true },
      OFFER_POLICY,
      OFFER_COUNTRY,
    );
    return items.map(toStoreOffer);
  }

  async getStoreDescriptions(appids: number[]): Promise<StoreDescription[]> {
    const [items, tagList] = await Promise.all([
      this.requestStoreItems(
        appids,
        { include_basic_info: true, include_platforms: true, include_tag_count: TAGS_PER_GAME },
        INTERACTIVE_POLICY,
      ),
      // Games only come with the identifiers of their tags.
      this.request(
        '/IStoreService/GetTagList/v1/',
        { language: 'english' },
        tagListSchema,
        INTERACTIVE_POLICY,
      ),
    ]);
    const tagNames = new Map(tagList.response.tags.map((tag) => [tag.tagid, tag.name]));
    return items.map((item) => toStoreDescription(item, tagNames));
  }

  async getReviews(appids: number[]): Promise<GameReviews[]> {
    const items = await this.requestStoreItems(
      appids,
      { include_reviews: true },
      INTERACTIVE_POLICY,
    );
    return items.flatMap((item) => toReviews(item) ?? []);
  }

  /** The store's API is public but undocumented. */
  private async requestStoreItems(
    appids: number[],
    dataRequest: Record<string, boolean | number>,
    policy: RequestPolicy,
    country = 'US',
  ): Promise<StoreItem[]> {
    const { response } = await this.request(
      '/IStoreBrowseService/GetItems/v1/',
      {
        input_json: JSON.stringify({
          ids: appids.map((id) => ({ appid: id })),
          context: { language: 'english', country_code: country },
          data_request: dataRequest,
        }),
      },
      storeItemsSchema,
      policy,
    );
    return response.store_items.filter((item) => item.appid > 0);
  }

  private async request<T extends z.ZodType>(
    path: string,
    params: Record<string, string>,
    schema: T,
    policy: RequestPolicy,
  ): Promise<z.infer<T>> {
    return (await this.requestAnswer(path, params, schema, policy)).data;
  }

  private async requestAnswer<T extends z.ZodType>(
    path: string,
    params: Record<string, string>,
    schema: T,
    policy: RequestPolicy,
  ): Promise<SteamAnswer<z.infer<T>>> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.requestOnce(path, params, schema, policy.timeoutMs);
      } catch (error) {
        const delay = policy.retryDelaysMs[attempt];
        if (!(error instanceof TransientSteamError) || delay === undefined) throw error;
        await this.sleepFn(delay);
      }
    }
  }

  private async requestOnce<T extends z.ZodType>(
    path: string,
    params: Record<string, string>,
    schema: T,
    timeoutMs: number,
  ): Promise<SteamAnswer<z.infer<T>>> {
    const url = `${API_URL}${path}?${new URLSearchParams(params)}`;
    let response: Response;
    let body: string;
    try {
      response = await this.fetchFn(url, {
        // A header, unlike a query parameter, keeps the key out of URLs and logs.
        headers: { 'x-webapi-key': this.apiKey },
        signal: AbortSignal.timeout(timeoutMs),
      });
      body = await response.text();
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new TransientSteamError(timedOut ? 'Steam timed out' : 'Steam could not be reached');
    }
    if (response.status === 429 || response.status >= 500) {
      throw new TransientSteamError(`Steam answered with HTTP ${response.status}`);
    }
    if (response.status === 401) throw new UnauthorizedSteamError('Steam answered with HTTP 401');
    if (!response.ok) throw new SteamApiError(`Steam answered with HTTP ${response.status}`);

    const parsed = schema.safeParse(parseJson(body));
    if (!parsed.success) throw new SteamApiError('Steam returned an unexpected response');
    return { data: parsed.data, result: response.headers.get('x-eresult') };
  }
}

function toStoreDetails(item: StoreItem): StoreDetails {
  const { assets, release, type } = item;
  return {
    appid: item.appid,
    coverUrl:
      assets?.asset_url_format && assets.header
        ? `${STORE_ASSET_URL}/${assets.asset_url_format.replace(FILENAME_PLACEHOLDER, assets.header)}`
        : null,
    isGame: type === undefined || !NOT_GAME_TYPES.has(type),
    releaseDate: earliestDate(release?.original_release_date, release?.steam_release_date),
    packageId: findPackage(item)?.packageid ?? null,
  };
}

/** The game on its own. What the store calls the best option can be a bundle with other games. */
function findPackage({ best_purchase_option, purchase_options }: StoreItem) {
  return [best_purchase_option, ...purchase_options].find((option) => option?.packageid);
}

function toStoreOffer(item: StoreItem): StoreOffer {
  const details = toStoreDetails(item);
  const comingSoon = item.release?.is_coming_soon ? describeRelease(item.release) : null;
  return {
    ...details,
    name: item.name ?? `App ${item.appid}`,
    // Until a game is out, this is only a guess.
    releaseDate: comingSoon === null ? details.releaseDate : null,
    isDlc: item.type === DLC_TYPE,
    isFree: item.is_free,
    comingSoon,
    price: toPrice(item),
    reviews: toReviews(item),
  };
}

function toPrice(item: StoreItem): Price | null {
  const packageOption = findPackage(item);
  const option = packageOption ?? item.best_purchase_option;
  if (!option?.formatted_final_price) return null;
  const { discount_pct: percent, formatted_original_price: original } = option;
  const endsAt = option.active_discounts[0]?.discount_end_date;
  return {
    current: option.formatted_final_price,
    discount:
      percent && original && !option.price_cannot_be_displayed_as_discount
        ? { percent, original, endsAt: endsAt ? new Date(endsAt * 1_000).toISOString() : null }
        : null,
    isBundle: !packageOption,
  };
}

function toStoreDescription(item: StoreItem, tagNames: Map<number, string>): StoreDescription {
  const { basic_info, categories, platforms, tags } = item;
  const controllers = categories?.controller_categoryids ?? [];
  return {
    appid: item.appid,
    name: item.name ?? `App ${item.appid}`,
    summary: basic_info?.short_description || null,
    developers: (basic_info?.developers ?? []).map((developer) => developer.name),
    steamTags: tags
      .toSorted((a, b) => b.weight - a.weight)
      .flatMap(({ tagid }) => tagNames.get(tagid) ?? []),
    playModes: (categories?.supported_player_categoryids ?? []).flatMap(
      (id) => PLAY_MODES.get(id) ?? [],
    ),
    controllerSupport: controllers.includes(FULL_CONTROLLER_SUPPORT)
      ? 'full'
      : controllers.includes(PARTIAL_CONTROLLER_SUPPORT)
        ? 'partial'
        : null,
    steamDeck: STEAM_DECK_SUPPORT.get(platforms?.steam_deck_compat_category as 1 | 2 | 3) ?? null,
    canBeBorrowed: categories?.feature_categoryids.includes(FAMILY_SHARING) ?? false,
  };
}

/** The date is only as precise as what the store displays. */
function describeRelease(release: NonNullable<StoreItem['release']>): string {
  const { coming_soon_display: display, steam_release_date: timestamp } = release;
  if (display === 'text_tba') return 'To be announced';
  if (!timestamp) return 'Coming soon';
  const date = new Date(timestamp * 1_000);
  const format = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString('en', { ...options, timeZone: 'UTC' });
  switch (display) {
    case 'date_full':
      return format({ day: 'numeric', month: 'short', year: 'numeric' });
    case 'date_month':
      return format({ month: 'short', year: 'numeric' });
    case 'date_quarter':
      return `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`;
    case 'date_year':
      return String(date.getUTCFullYear());
    default:
      return 'Coming soon';
  }
}

function toReviews({ appid: id, reviews }: StoreItem): GameReviews | null {
  const summary = reviews?.summary_filtered;
  if (!summary || summary.review_count === 0) return null;
  return {
    appid: id,
    label: summary.review_score_label,
    percentPositive: summary.percent_positive,
    reviewCount: summary.review_count,
  };
}

/** Steam gives seconds, or zero for an unknown date. */
function earliestDate(...timestamps: (number | undefined)[]): string | null {
  const known = timestamps.flatMap((timestamp) => timestamp || []);
  if (known.length === 0) return null;
  return new Date(Math.min(...known) * 1_000).toISOString().slice(0, 10);
}

function toSteamGame(game: z.infer<typeof gameSchema>): SteamGame {
  return {
    appid: game.appid,
    name: game.name || null,
    iconUrl: game.img_icon_url ? `${ICON_URL}/${game.appid}/${game.img_icon_url}.jpg` : null,
    playtimeForever: game.playtime_forever,
    playtime2weeks: game.playtime_2weeks ?? null,
  };
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}
