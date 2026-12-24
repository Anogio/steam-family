import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DATABASE, type Database, type Transaction } from '../database/database.provider.ts';
import { games } from '../database/schema/index.ts';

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
