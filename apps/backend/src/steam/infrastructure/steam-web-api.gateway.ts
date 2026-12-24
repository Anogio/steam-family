import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import {
  type OwnedGame,
  type OwnedGamesResult,
  SteamApiError,
  SteamGateway,
  type SteamProfile,
} from '../application/steam-gateway.ts';

const API_URL = 'https://api.steampowered.com';
const ICON_URL = 'https://media.steampowered.com/steamcommunity/public/images/apps';
const PROFILES_PER_REQUEST = 100;

const minutes = z.number().int().nonnegative();

const ownedGamesSchema = z.object({
  response: z.object({
    game_count: minutes.optional(),
    games: z
      .array(
        z.object({
          appid: z.number().int().positive(),
          name: z.string().optional(),
          img_icon_url: z.string().optional(),
          playtime_forever: minutes,
          playtime_2weeks: minutes.optional(),
        }),
      )
      .optional(),
  }),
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

interface RequestPolicy {
  timeoutMs: number;
  /** Waits between attempts. Their count is the number of retries. */
  retryDelaysMs: number[];
}

/**
 * Worst cases add up to about 26 seconds, which keeps "add a member" (one profile request, then
 * one library request) under the 30-second limit of the frontend's proxy.
 */
const PROFILE_POLICY: RequestPolicy = { timeoutMs: 3_000, retryDelaysMs: [500] };
const LIBRARY_POLICY: RequestPolicy = { timeoutMs: 6_000, retryDelaysMs: [500, 1_000] };

class TransientSteamError extends SteamApiError {}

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
        PROFILE_POLICY,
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
    return {
      kind: 'available',
      games: games.map(
        (game): OwnedGame => ({
          appid: game.appid,
          name: game.name || null,
          iconUrl: game.img_icon_url ? `${ICON_URL}/${game.appid}/${game.img_icon_url}.jpg` : null,
          playtimeForever: game.playtime_forever,
          playtime2weeks: game.playtime_2weeks ?? null,
        }),
      ),
    };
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
    if (!response.ok) throw new SteamApiError(`Steam answered with HTTP ${response.status}`);

    const parsed = schema.safeParse(parseJson(body));
    if (!parsed.success) throw new SteamApiError('Steam returned an unexpected response');
    return parsed.data;
  }
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}
