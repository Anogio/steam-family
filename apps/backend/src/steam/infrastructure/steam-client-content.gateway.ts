import { once } from 'node:events';
import { z } from 'zod';
import type { PurchasableGame } from '../application/steam-content-gateway.ts';
import { SteamContentGateway } from '../application/steam-content-gateway.ts';
import { SteamApiError } from '../application/steam-gateway.ts';
import { type Depot, installedSize, REDISTRIBUTABLES_APPID } from '../domain/installed-size.ts';

const TIMEOUT_MS = 60_000;

const depotSchema = z.object({
  config: z
    .object({
      oslist: z.string().optional(),
      osarch: z.string().optional(),
      language: z.string().optional(),
      lowviolence: z.string().optional(),
      realm: z.string().optional(),
      optionaldlc: z.string().optional(),
    })
    .optional(),
  // The download size next to it is often zero or absurd.
  manifests: z
    .object({ public: z.object({ size: z.coerce.number().optional() }).optional() })
    .optional(),
  depotfromapp: z.coerce.number().optional(),
  dlcappid: z.string().optional(),
  optional: z.string().optional(),
});
const appSchema = z.object({ depots: z.record(z.string(), z.unknown()) });
const packageSchema = z.object({ depotids: z.array(z.number()) });

/** Asks Steam the way its desktop client does, without an account. */
export class SteamClientContentGateway extends SteamContentGateway {
  async getInstalledSizes(games: PurchasableGame[]): Promise<Map<number, number>> {
    // Loaded on demand: only the daily collection needs this large library.
    const { default: SteamUser } = await import('steam-user');
    const client = new SteamUser({
      autoRelogin: false,
      dataDirectory: null,
      enablePicsCache: false,
    });
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const failure = new Promise<never>((_, reject) => {
      // Kept for the whole life of the client, as an unhandled error would end the process.
      client.on('error', () => reject(new SteamApiError('Steam refused the connection')));
      signal.addEventListener('abort', () => reject(new SteamApiError('Steam timed out')));
    });
    try {
      return await Promise.race([failure, this.collectSizes(client, games)]);
    } finally {
      client.logOff();
    }
  }

  private async collectSizes(
    client: InstanceType<typeof import('steam-user').default>,
    games: PurchasableGame[],
  ): Promise<Map<number, number>> {
    const loggedOn = once(client, 'loggedOn');
    client.logOn({ anonymous: true });
    await loggedOn;

    const packageIds = new Set(games.flatMap(({ packageId }) => packageId ?? []));
    const { apps, packages } = await client.getProductInfo(
      games.map((game) => game.appid),
      [...packageIds],
      true,
    );
    const depotsByAppid = new Map(
      games.map(({ appid }) => [appid, parseDepots(apps[appid]?.appinfo)]),
    );
    await this.fillBorrowedSizes(client, [...depotsByAppid.values()].flat());

    const sizes = new Map<number, number>();
    for (const { appid, packageId } of games) {
      const purchased = packageSchema.safeParse(packages[packageId ?? 0]?.packageinfo);
      const depotIds = new Set(purchased.success ? purchased.data.depotids : []);
      const size = installedSize(depotsByAppid.get(appid) ?? [], depotIds);
      if (size !== null) sizes.set(appid, size);
    }
    return sizes;
  }

  /** A depot that comes from another app has its size there. */
  private async fillBorrowedSizes(
    client: InstanceType<typeof import('steam-user').default>,
    depots: Depot[],
  ): Promise<void> {
    const borrowed = depots.filter(
      ({ size, sourceAppid }) =>
        size === null && sourceAppid !== null && sourceAppid !== REDISTRIBUTABLES_APPID,
    );
    if (borrowed.length === 0) return;
    const sourceAppids = new Set(borrowed.flatMap(({ sourceAppid }) => sourceAppid ?? []));
    const { apps } = await client.getProductInfo([...sourceAppids], [], true);
    const sizes = new Map(
      Object.values(apps)
        .flatMap(({ appinfo }) => parseDepots(appinfo))
        .flatMap(({ id, size }) => (size === null ? [] : [[id, size] as const])),
    );
    for (const depot of borrowed) depot.size = sizes.get(depot.id) ?? null;
  }
}

export function parseDepots(appInfo: unknown): Depot[] {
  const app = appSchema.safeParse(appInfo);
  if (!app.success) return [];
  return Object.entries(app.data.depots).flatMap(([key, value]) => {
    // Settings and branches sit next to the depots, which have a number.
    const id = Number(key);
    const depot = depotSchema.safeParse(value);
    if (!Number.isInteger(id) || !depot.success) return [];
    const { config, manifests, depotfromapp, dlcappid, optional } = depot.data;
    return {
      id,
      size: manifests?.public?.size || null,
      systems: config?.oslist ? config.oslist.split(',') : [],
      language: config?.language || null,
      architecture: config?.osarch || null,
      sourceAppid: depotfromapp ?? null,
      isExtra:
        Boolean(dlcappid || optional || config?.optionaldlc) ||
        config?.lowviolence === '1' ||
        config?.realm === 'steamchina',
    };
  });
}
