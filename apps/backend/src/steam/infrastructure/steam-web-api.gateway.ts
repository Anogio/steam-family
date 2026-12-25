import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import {
  type FriendIdsResult,
  type GamePlaytime,
  type OwnedGamesResult,
  SteamApiError,
  type SteamGame,
  SteamGateway,
  type SteamProfile,
} from '../application/steam-gateway.ts';

const API_URL = 'https://api.steampowered.com';
const ICON_URL = 'https://media.steampowered.com/steamcommunity/public/images/apps';
const PROFILES_PER_REQUEST = 100;

const minutes = z.number().int().nonnegative();

const appid = z.number().int().positive();

const gameSchema = z.object({
  appid,
  name: z.string().optional(),
  img_icon_url: z.string().optional(),
  playtime_forever: minutes,
  playtime_2weeks: minutes.optional(),
});

const ownedGamesSchema = z.object({
  response: z.object({ game_count: minutes.optional(), games: z.array(gameSchema).optional() }),
});

const recentGamesSchema = z.object({
  response: z.object({ games: z.array(gameSchema).default([]) }),
});

const keyOwnerPlaytimeSchema = z.object({
  response: z.object({ games: z.array(z.object({ appid, playtime_forever: minutes })) }),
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

/** Someone waits for these answers. Libraries are collected in the background. */
const INTERACTIVE_POLICY: RequestPolicy = { timeoutMs: 3_000, retryDelaysMs: [500] };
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

  async getOwnedGames(steamId64: string): Promise<OwnedGamesResult> {
    const { response } = await this.request(
      '/IPlayerService/GetOwnedGames/v1/',
      {
        steamid: steamId64,
        include_appinfo: 'true',
        include_played_free_games: 'true',
        // By default Steam silently leaves out games it has not vetted yet.
        skip_unvetted_apps: 'false',
      },
      ownedGamesSchema,
      LIBRARY_POLICY,
    );

    // Steam answers a private library with an empty object, and an empty one with a zero count.
    if (response.game_count === undefined) {
      if (response.games === undefined) return { kind: 'unavailable' };
      throw new SteamApiError('Steam returned games without a count');
    }
    const games = response.games ?? [];
    const uniqueAppids = new Set(games.map((game) => game.appid));
    if (games.length !== response.game_count || uniqueAppids.size !== games.length) {
      throw new SteamApiError('Steam returned an incomplete library');
    }
    return { kind: 'available', games: games.map(toSteamGame) };
  }

  async getRecentlyPlayedGames(steamId64: string): Promise<SteamGame[]> {
    const { response } = await this.request(
      '/IPlayerService/GetRecentlyPlayedGames/v1/',
      { steamid: steamId64 },
      recentGamesSchema,
      LIBRARY_POLICY,
    );
    return response.games.map(toSteamGame);
  }

  async getKeyOwnerPlaytime(): Promise<GamePlaytime[]> {
    const { response } = await this.request(
      '/IPlayerService/ClientGetLastPlayedTimes/v1/',
      {},
      keyOwnerPlaytimeSchema,
      LIBRARY_POLICY,
    );
    return response.games.map((game) => ({
      appid: game.appid,
      playtimeForever: game.playtime_forever,
    }));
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
