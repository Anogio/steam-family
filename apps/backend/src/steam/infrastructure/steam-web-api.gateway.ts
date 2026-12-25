import { setTimeout as sleep } from 'node:timers/promises';
import type { GameReviews, SteamProfile } from '@steam-family/api-types';
import { z } from 'zod';
import {
  type FriendIdsResult,
  type LibraryResult,
  type Patience,
  SteamApiError,
  type SteamGame,
  SteamGateway,
  type StoreDetails,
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

/** What the store calls demos and software. */
const NOT_GAME_TYPES = new Set([1, 6]);
/** Bundles have no package. */
const purchaseOptionSchema = z.object({ packageid: z.number().optional() });
const storeDetailsSchema = z.object({
  response: z.object({
    store_items: z.array(
      z.object({
        // Zero for games that left the store.
        appid: z.number(),
        type: z.number().optional(),
        assets: z
          .object({ asset_url_format: z.string().optional(), header: z.string().optional() })
          .optional(),
        release: z
          .object({
            steam_release_date: z.number().optional(),
            // Set for games that came out elsewhere before.
            original_release_date: z.number().optional(),
          })
          .optional(),
        best_purchase_option: purchaseOptionSchema.optional(),
        purchase_options: z.array(purchaseOptionSchema).default([]),
      }),
    ),
  }),
});

const reviewsSchema = z.object({
  response: z.object({
    store_items: z.array(
      z.object({
        // Zero for games that left the store.
        appid: z.number(),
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
      }),
    ),
  }),
});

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

  async getStoreDetails(appids: number[], patience: Patience): Promise<StoreDetails[]> {
    const { response } = await this.requestStoreItems(
      appids,
      { include_assets: true, include_release: true, include_all_purchase_options: true },
      storeDetailsSchema,
      patience === 'patient' ? PATIENT_POLICY : INTERACTIVE_POLICY,
    );
    return response.store_items
      .filter((item) => item.appid > 0)
      .map(({ appid: id, type, assets, release, best_purchase_option, purchase_options }) => ({
        appid: id,
        coverUrl:
          assets?.asset_url_format && assets.header
            ? `${STORE_ASSET_URL}/${assets.asset_url_format.replace(FILENAME_PLACEHOLDER, assets.header)}`
            : null,
        isGame: type === undefined || !NOT_GAME_TYPES.has(type),
        releaseDate: earliestDate(release?.original_release_date, release?.steam_release_date),
        packageId:
          [best_purchase_option, ...purchase_options].find((option) => option?.packageid)
            ?.packageid ?? null,
      }));
  }

  async getReviews(appids: number[]): Promise<GameReviews[]> {
    const { response } = await this.requestStoreItems(
      appids,
      { include_reviews: true },
      reviewsSchema,
      INTERACTIVE_POLICY,
    );
    return response.store_items.flatMap(({ appid: id, reviews }) => {
      const summary = reviews?.summary_filtered;
      if (!summary || summary.review_count === 0) return [];
      return {
        appid: id,
        label: summary.review_score_label,
        percentPositive: summary.percent_positive,
        reviewCount: summary.review_count,
      };
    });
  }

  /** The store's API is public but undocumented. */
  private requestStoreItems<T extends z.ZodType>(
    appids: number[],
    dataRequest: Record<string, boolean>,
    schema: T,
    policy: RequestPolicy,
  ): Promise<z.infer<T>> {
    return this.request(
      '/IStoreBrowseService/GetItems/v1/',
      {
        input_json: JSON.stringify({
          ids: appids.map((id) => ({ appid: id })),
          context: { language: 'english', country_code: 'US' },
          data_request: dataRequest,
        }),
      },
      schema,
      policy,
    );
  }

  private async request<T extends z.ZodType>(
    path: string,
    params: Record<string, string>,
    schema: T,
    policy: RequestPolicy,
  ): Promise<z.infer<T>> {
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
  ): Promise<z.infer<T>> {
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
    return parsed.data;
  }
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
