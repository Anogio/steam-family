import { once } from 'node:events';
import type SteamUser from 'steam-user';
import { z } from 'zod';
import type { PurchasableGame } from '../application/steam-content-gateway.ts';
import { SteamContentGateway } from '../application/steam-content-gateway.ts';
import { SteamApiError } from '../application/steam-gateway.ts';
import { type Depot, installedSize, REDISTRIBUTABLES_APPID } from '../domain/installed-size.ts';

const TIMEOUT_MS = 120_000;
/** Steam's answers are large, and the worker has little memory. */
const GAMES_PER_REQUEST = 50;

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
    const { default: Client } = await import('steam-user');
    const client = new Client({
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
    client: SteamUser,
    games: PurchasableGame[],
  ): Promise<Map<number, number>> {
    const loggedOn = once(client, 'loggedOn');
    client.logOn({ anonymous: true });
    await loggedOn;

    const sizes = new Map<number, number>();
    for (let start = 0; start < games.length; start += GAMES_PER_REQUEST) {
      const batch = games.slice(start, start + GAMES_PER_REQUEST);
      for (const [appid, size] of await this.collectBatch(client, batch)) sizes.set(appid, size);
    }
    return sizes;
  }

  private async collectBatch(
    client: SteamUser,
    games: PurchasableGame[],
  ): Promise<[number, number][]> {
    const packageIds = new Set(games.flatMap(({ packageId }) => packageId ?? []));
    const appids = games.map((game) => game.appid);
    const { depotsByAppid, depotIdsByPackage } = await readProducts(client, appids, [
      ...packageIds,
    ]);
    await this.fillBorrowedSizes(client, [...depotsByAppid.values()].flat());

    return games.flatMap(({ appid, packageId }) => {
      const purchased = new Set(depotIdsByPackage.get(packageId ?? 0));
      const size = installedSize(depotsByAppid.get(appid) ?? [], purchased);
      return size === null ? [] : [[appid, size] satisfies [number, number]];
    });
  }

  /** A depot that comes from another app has its size there. */
  private async fillBorrowedSizes(client: SteamUser, depots: Depot[]): Promise<void> {
    const borrowed = depots.filter(
      ({ size, sourceAppid }) =>
        size === null && sourceAppid !== null && sourceAppid !== REDISTRIBUTABLES_APPID,
    );
    if (borrowed.length === 0) return;
    const sourceAppids = new Set(borrowed.flatMap(({ sourceAppid }) => sourceAppid ?? []));
    const { depotsByAppid } = await readProducts(client, [...sourceAppids], []);
    const sizes = new Map(
      [...depotsByAppid.values()]
        .flat()
        .flatMap(({ id, size }) => (size === null ? [] : [[id, size] as const])),
    );
    for (const depot of borrowed) depot.size = sizes.get(depot.id) ?? null;
  }
}

async function readProducts(client: SteamUser, appids: number[], packageIds: number[]) {
  const products = await client.getProductInfo(appids, packageIds, true);
  const depotsByAppid = new Map(
    Object.entries(products.apps).map(([appid, { appinfo }]) => [
      Number(appid),
      parseDepots(appinfo),
    ]),
  );
  const depotIdsByPackage = new Map(
    Object.entries(products.packages).map(([packageId, { packageinfo }]) => {
      const parsed = packageSchema.safeParse(packageinfo);
      return [Number(packageId), parsed.success ? parsed.data.depotids : []];
    }),
  );
  // The library holds on to its answers for an hour, which would fill the worker's memory.
  for (const answers of [products.apps, products.packages]) {
    for (const id of Object.keys(answers)) delete answers[id];
  }
  return { depotsByAppid, depotIdsByPackage };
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
