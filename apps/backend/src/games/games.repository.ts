import { Inject, Injectable } from '@nestjs/common';
import type { GameSummary } from '@steam-family/api-types';
import { asc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { DATABASE, type Database, type Transaction } from '../database/database.provider.ts';
import { games } from '../database/schema/index.ts';
import type { PurchasableGame } from '../steam/application/steam-content-gateway.ts';
import type { StoreDetails } from '../steam/application/steam-gateway.ts';

export interface GameMetadata {
  appid: number;
  name: string | null;
  iconUrl: string | null;
}

export const ROWS_PER_INSERT = 1_000;

@Injectable()
export class GamesRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async exists(appid: number): Promise<boolean> {
    const rows = await this.db
      .select({ appid: games.appid })
      .from(games)
      .where(eq(games.appid, appid));
    return rows.length > 0;
  }

  /** The daily collection completes it. */
  async add({
    appid,
    name,
    coverUrl,
  }: Pick<GameSummary, 'appid' | 'name' | 'coverUrl'>): Promise<void> {
    await this.db.insert(games).values({ appid, name, coverUrl }).onConflictDoNothing();
  }

  async listWithStaleStoreDetails(staleBefore: Date): Promise<number[]> {
    const rows = await this.db
      .select({ appid: games.appid })
      .from(games)
      .where(or(isNull(games.storeCheckedAt), lt(games.storeCheckedAt, staleBefore)))
      .orderBy(asc(games.appid));
    return rows.map((row) => row.appid);
  }

  /** Games without details have left the store. They keep what was known about them. */
  async saveStoreDetails(checkedAppids: number[], details: StoreDetails[]): Promise<void> {
    const detailsByAppid = new Map(details.map((item) => [item.appid, item]));
    const storeCheckedAt = new Date();
    await this.db.transaction(async (tx) => {
      // A consistent order prevents deadlocks with collections of the same games.
      for (const appid of checkedAppids.toSorted((a, b) => a - b)) {
        const found = detailsByAppid.get(appid);
        await tx
          .update(games)
          .set({
            storeCheckedAt,
            coverUrl: found?.coverUrl,
            isGame: found?.isGame,
            releaseDate: found?.releaseDate,
            storePackageId: found?.packageId,
          })
          .where(eq(games.appid, appid));
      }
    });
  }

  async listPurchasable(): Promise<PurchasableGame[]> {
    return this.db
      .select({ appid: games.appid, packageId: games.storePackageId })
      .from(games)
      .where(eq(games.isGame, true))
      .orderBy(asc(games.appid));
  }

  /** Games without a size keep the one that was known. */
  async saveInstalledSizes(sizes: Map<number, number>): Promise<void> {
    const rows = JSON.stringify([...sizes].map(([appid, size]) => ({ appid, size })));
    await this.db.execute(sql`
      UPDATE games SET installed_size = found.size
      FROM json_to_recordset(${rows}::json) AS found(appid int, size bigint)
      WHERE games.appid = found.appid AND games.installed_size IS DISTINCT FROM found.size
    `);
  }

  /** Keeps known metadata when Steam omits it, and leaves unchanged rows untouched. */
  async saveMetadata(metadata: GameMetadata[], tx: Transaction): Promise<void> {
    // A consistent order prevents deadlocks between accounts that own the same games.
    const sorted = metadata.toSorted((a, b) => a.appid - b.appid);
    const name = sql`coalesce(excluded.name, ${games.name})`;
    const iconUrl = sql`coalesce(excluded.icon_url, ${games.iconUrl})`;
    for (let start = 0; start < sorted.length; start += ROWS_PER_INSERT) {
      await tx
        .insert(games)
        .values(
          sorted
            .slice(start, start + ROWS_PER_INSERT)
            .map((game) => ({ appid: game.appid, name: game.name, iconUrl: game.iconUrl })),
        )
        .onConflictDoUpdate({
          target: games.appid,
          set: { name, iconUrl, metadataUpdatedAt: sql`now()` },
          setWhere: sql`(${games.name}, ${games.iconUrl}) IS DISTINCT FROM (${name}, ${iconUrl})`,
        });
    }
  }
}
