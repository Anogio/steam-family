import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../../database/database.provider.ts';
import { librarySnapshotGames, librarySnapshots } from '../../database/schema/index.ts';
import { GamesRepository, ROWS_PER_INSERT } from '../../games/games.repository.ts';
import type { SteamGame } from '../../steam/application/steam-gateway.ts';
import { SteamAccountsRepository } from '../../steam/infrastructure/steam-accounts.repository.ts';

@Injectable()
export class SnapshotsRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly games: GamesRepository,
    private readonly accounts: SteamAccountsRepository,
  ) {}

  /** Replaces the account's snapshot for that UTC day as a whole, or changes nothing at all. */
  async saveDailySnapshot(
    steamAccountId: string,
    { owned, borrowed }: { owned: SteamGame[]; borrowed: SteamGame[] },
    collectedAt: Date,
  ): Promise<void> {
    const snapshotDate = collectedAt.toISOString().slice(0, 10);
    await this.db.transaction(async (tx) => {
      await this.games.saveMetadata([...owned, ...borrowed], tx);
      const [snapshot] = await tx
        .insert(librarySnapshots)
        .values({ steamAccountId, snapshotDate, collectedAt })
        .onConflictDoUpdate({
          target: [librarySnapshots.steamAccountId, librarySnapshots.snapshotDate],
          set: { collectedAt },
        })
        .returning({ id: librarySnapshots.id });
      if (!snapshot) throw new Error('Snapshot was not saved');

      await tx.delete(librarySnapshotGames).where(eq(librarySnapshotGames.snapshotId, snapshot.id));
      const toRow = (game: SteamGame, isOwned: boolean) => ({
        snapshotId: snapshot.id,
        appid: game.appid,
        playtimeForever: game.playtimeForever,
        playtime2weeks: game.playtime2weeks,
        isOwned,
      });
      const rows = [
        ...owned.map((game) => toRow(game, true)),
        ...borrowed.map((game) => toRow(game, false)),
      ];
      for (let start = 0; start < rows.length; start += ROWS_PER_INSERT) {
        await tx.insert(librarySnapshotGames).values(rows.slice(start, start + ROWS_PER_INSERT));
      }
      await this.accounts.recordSyncStatus(steamAccountId, 'success', tx);
    });
  }
}
