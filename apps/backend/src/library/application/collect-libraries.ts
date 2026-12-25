import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../shared/errors.ts';
import { SteamGateway } from '../../steam/application/steam-gateway.ts';
import { SteamAccountsRepository } from '../../steam/infrastructure/steam-accounts.repository.ts';
import type { CollectionOutcome } from '../domain/collection-report.ts';
import { SnapshotsRepository } from '../infrastructure/snapshots.repository.ts';

/** The only implementation of library collection. Callers decide which accounts to collect. */
@Injectable()
export class CollectLibraries {
  private readonly logger = new Logger(CollectLibraries.name);

  constructor(
    private readonly steam: SteamGateway,
    private readonly accounts: SteamAccountsRepository,
    private readonly snapshots: SnapshotsRepository,
  ) {}

  /** Never rejects because of one account: its failure is reported as that account's outcome. */
  async execute(steamAccountIds: string[]): Promise<CollectionOutcome[]> {
    const outcomes: CollectionOutcome[] = [];
    for (const steamAccountId of steamAccountIds) {
      outcomes.push(await this.collectOne(steamAccountId));
    }
    return outcomes;
  }

  async collectOne(steamAccountId: string): Promise<CollectionOutcome> {
    const startedAt = Date.now();
    const outcome = await this.tryCollect(steamAccountId);
    this.logger.log({
      event: 'library_collection',
      steamAccountId,
      outcome: outcome.kind,
      gameCount: outcome.kind === 'success' ? outcome.gameCount : undefined,
      durationMs: Date.now() - startedAt,
    });
    return outcome;
  }

  private async tryCollect(steamAccountId: string): Promise<CollectionOutcome> {
    try {
      return await this.collect(steamAccountId);
    } catch (error) {
      return this.recordFailure(steamAccountId, error);
    }
  }

  private async collect(steamAccountId: string): Promise<CollectionOutcome> {
    const account = await this.accounts.findById(steamAccountId);
    if (!account) throw new Error('Steam account not found');
    await this.accounts.recordSyncAttempt(account.id, new Date());

    const library = await this.steam.getLibrary(account.steamId64);
    if (library.kind === 'unavailable') {
      await this.accounts.recordSyncStatus(account.id, 'unavailable');
      return { kind: 'unavailable' };
    }
    await this.snapshots.saveDailySnapshot(account.id, library, new Date());
    return { kind: 'success', gameCount: library.owned.length };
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
