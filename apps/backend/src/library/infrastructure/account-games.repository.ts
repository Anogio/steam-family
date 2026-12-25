import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../../database/database.provider.ts';
import { accountGames, playtimeHistory, steamAccounts } from '../../database/schema/index.ts';
import { GamesRepository, ROWS_PER_INSERT } from '../../games/games.repository.ts';
import type { SteamGame } from '../../steam/application/steam-gateway.ts';
import { SteamAccountsRepository } from '../../steam/infrastructure/steam-accounts.repository.ts';

@Injectable()
export class AccountGamesRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly games: GamesRepository,
    private readonly accounts: SteamAccountsRepository,
  ) {}

  /** Saves a complete library and the day's playtime, or changes nothing at all. */
  async save(
    steamAccountId: string,
    { owned, borrowed }: { owned: SteamGame[]; borrowed: SteamGame[] },
    collectedAt: Date,
  ): Promise<void> {
    const library = [...owned, ...borrowed];
    const date = collectedAt.toISOString().slice(0, 10);
    await this.db.transaction(async (tx) => {
      // Concurrent collections wait here, so that only one of them is the first.
      const [account] = await tx
        .select({ libraryCollectedAt: steamAccounts.libraryCollectedAt })
        .from(steamAccounts)
        .where(eq(steamAccounts.id, steamAccountId))
        .for('no key update');
      if (!account) throw new Error('Steam account not found');
      const isFirstCollection = account.libraryCollectedAt === null;
      // The database's clock, because this is compared with the dates when members joined.
      const addedAt = isFirstCollection ? null : sql`now()`;

      await this.games.saveMetadata(library, tx);
      const toRow = (game: SteamGame) => ({
        steamAccountId,
        appid: game.appid,
        playtimeForever: game.playtimeForever,
        playtime2weeks: game.playtime2weeks,
      });
      const rows = [
        ...owned.map((game) => ({ ...toRow(game), status: 'owned' as const, addedAt })),
        ...borrowed.map((game) => ({ ...toRow(game), status: 'borrowed' as const, addedAt: null })),
      ];
      for (const batch of batches(rows)) {
        await tx
          .insert(accountGames)
          .values(batch)
          .onConflictDoUpdate({
            target: [accountGames.steamAccountId, accountGames.appid],
            set: {
              status: sql`excluded.status`,
              // Only buying a borrowed game makes it new. Otherwise the first date stays.
              addedAt: sql`CASE
                WHEN 'borrowed' IN (${accountGames.status}, excluded.status) THEN excluded.added_at
                ELSE ${accountGames.addedAt}
              END`,
              playtimeForever: sql`excluded.playtime_forever`,
              playtime2weeks: sql`excluded.playtime_2weeks`,
            },
          });
      }

      const missing = and(
        eq(accountGames.steamAccountId, steamAccountId),
        sql`${accountGames.appid} <> ALL (${sql.param(library.map((game) => game.appid))}::int[])`,
      );
      await tx.delete(accountGames).where(and(missing, eq(accountGames.status, 'borrowed')));
      await tx.update(accountGames).set({ status: 'removed' }).where(missing);

      await tx
        .delete(playtimeHistory)
        .where(
          and(eq(playtimeHistory.steamAccountId, steamAccountId), eq(playtimeHistory.date, date)),
        );
      const played = library
        .filter((game) => game.playtimeForever > 0)
        .map(({ appid, playtimeForever }) => ({ steamAccountId, date, appid, playtimeForever }));
      for (const batch of batches(played)) await tx.insert(playtimeHistory).values(batch);

      await tx
        .update(steamAccounts)
        .set({ libraryCollectedAt: collectedAt })
        .where(eq(steamAccounts.id, steamAccountId));
      await this.accounts.recordSyncStatus(steamAccountId, 'success', tx);
    });
  }
}

function batches<T>(rows: T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / ROWS_PER_INSERT) }, (_, index) =>
    rows.slice(index * ROWS_PER_INSERT, (index + 1) * ROWS_PER_INSERT),
  );
}
