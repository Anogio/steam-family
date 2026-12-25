import { Injectable, Logger } from '@nestjs/common';
import { AccountLock } from '../../database/account-lock.ts';
import { describeError } from '../../shared/errors.ts';
import { SteamGateway } from '../../steam/application/steam-gateway.ts';
import { SteamAccountsRepository } from '../../steam/infrastructure/steam-accounts.repository.ts';
import type { CollectionOutcome } from '../domain/collection-report.ts';
import { isHistoryOf, mergeLibrary } from '../domain/played-games.ts';
import { SnapshotsRepository } from '../infrastructure/snapshots.repository.ts';

/** The only implementation of library collection. Callers decide which accounts to collect. */
@Injectable()
export class CollectLibraries {
  private readonly logger = new Logger(CollectLibraries.name);

  constructor(
    private readonly steam: SteamGateway,
    private readonly accounts: SteamAccountsRepository,
    private readonly snapshots: SnapshotsRepository,
    private readonly lock: AccountLock,
  ) {}

  /** Never rejects because of one account: its failure is reported as that account's outcome. */
  async execute(steamAccountIds: string[]): Promise<Map<string, CollectionOutcome>> {
    const outcomes = new Map<string, CollectionOutcome>();
    for (const steamAccountId of steamAccountIds) {
      outcomes.set(steamAccountId, await this.collectOne(steamAccountId));
    }
    return outcomes;
  }

  async collectOne(steamAccountId: string): Promise<CollectionOutcome> {
    const startedAt = Date.now();
    const outcome = await this.collectWithLock(steamAccountId);
    this.logger.log({
      event: 'library_collection',
      steamAccountId,
      outcome: outcome.kind,
      gameCount: outcome.kind === 'success' ? outcome.gameCount : undefined,
      durationMs: Date.now() - startedAt,
    });
    return outcome;
  }

  private async collectWithLock(steamAccountId: string): Promise<CollectionOutcome> {
    try {
      const outcome = await this.lock.tryRun(steamAccountId, async () => {
        try {
          return await this.collect(steamAccountId);
        } catch (error) {
          return await this.recordFailure(steamAccountId, error);
        }
      });
      return outcome ?? { kind: 'already_running' };
    } catch (error) {
      this.logFailure('collection_lock_failed', steamAccountId, error);
      return { kind: 'error' };
    }
  }

  private async collect(steamAccountId: string): Promise<CollectionOutcome> {
    const account = await this.accounts.findById(steamAccountId);
    if (!account) throw new Error('Steam account not found');
    await this.accounts.recordSyncAttempt(account.id, new Date());

    const library = await this.steam.getOwnedGames(account.steamId64);
    if (library.kind === 'unavailable') {
      await this.accounts.recordSyncStatus(account.id, 'unavailable');
      return { kind: 'unavailable' };
    }
    const owned = library.games;
    const [recentlyPlayed, keyOwnerPlaytime, previous] = await Promise.all([
      this.orNothing(account.id, this.steam.getRecentlyPlayedGames(account.steamId64)),
      this.orNothing(account.id, this.steam.getKeyOwnerPlaytime()),
      this.snapshots.findLatestEntries(account.id),
    ]);
    const fullHistory = isHistoryOf(owned, keyOwnerPlaytime) ? keyOwnerPlaytime : [];
    const entries = mergeLibrary({ owned, recentlyPlayed, fullHistory, previous });
    await this.snapshots.saveDailySnapshot(account.id, entries, new Date());
    return { kind: 'success', gameCount: owned.length };
  }

  /** Borrowed games are an addition: without them, the owned games are still worth saving. */
  private async orNothing<T>(steamAccountId: string, request: Promise<T[]>): Promise<T[]> {
    try {
      return await request;
    } catch (error) {
      this.logger.warn({
        event: 'borrowed_games_not_collected',
        steamAccountId,
        reason: describeError(error),
      });
      return [];
    }
  }

  private async recordFailure(steamAccountId: string, error: unknown): Promise<CollectionOutcome> {
    this.logFailure('library_collection_failed', steamAccountId, error);
    try {
      await this.accounts.recordSyncStatus(steamAccountId, 'error');
    } catch (statusError) {
      this.logFailure('sync_status_not_recorded', steamAccountId, statusError);
    }
    return { kind: 'error' };
  }

  private logFailure(event: string, steamAccountId: string, error: unknown): void {
    this.logger.error({ event, steamAccountId, reason: describeError(error) });
  }
}
