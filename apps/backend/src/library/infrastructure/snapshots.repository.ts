import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../../database/database.provider.ts';
import { librarySnapshotGames, librarySnapshots } from '../../database/schema/index.ts';
import { GamesRepository, ROWS_PER_INSERT } from '../../games/games.repository.ts';
import { SteamAccountsRepository } from '../../steam/infrastructure/steam-accounts.repository.ts';
import type { LibraryEntry, PreviousEntry } from '../domain/played-games.ts';

@Injectable()
export class SnapshotsRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly games: GamesRepository,
    private readonly accounts: SteamAccountsRepository,
  ) {}

  async findLatestEntries(steamAccountId: string): Promise<PreviousEntry[]> {
    const latest = this.db
      .select({ id: librarySnapshots.id })
      .from(librarySnapshots)
      .where(eq(librarySnapshots.steamAccountId, steamAccountId))
      .orderBy(desc(librarySnapshots.snapshotDate))
      .limit(1);
    return this.db
      .select({
        appid: librarySnapshotGames.appid,
        playtimeForever: librarySnapshotGames.playtimeForever,
        isOwned: librarySnapshotGames.isOwned,
      })
      .from(librarySnapshotGames)
      .where(eq(librarySnapshotGames.snapshotId, latest));
  }

  /** Replaces the account's snapshot for that UTC day as a whole, or changes nothing at all. */
  async saveDailySnapshot(
    steamAccountId: string,
    entries: LibraryEntry[],
    collectedAt: Date,
  ): Promise<void> {
    const snapshotDate = collectedAt.toISOString().slice(0, 10);
    await this.db.transaction(async (tx) => {
      await this.games.saveMetadata(entries, tx);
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
      const rows = entries.map((game) => ({
        snapshotId: snapshot.id,
        appid: game.appid,
        playtimeForever: game.playtimeForever,
        playtime2weeks: game.playtime2weeks,
        isOwned: game.isOwned,
      }));
      for (let start = 0; start < rows.length; start += ROWS_PER_INSERT) {
        await tx.insert(librarySnapshotGames).values(rows.slice(start, start + ROWS_PER_INSERT));
      }
      await this.accounts.recordSyncStatus(steamAccountId, 'success', tx);
    });
  }
}
