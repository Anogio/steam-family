import { Injectable } from '@nestjs/common';
import { SteamProfiles } from '../../steam/application/steam-profiles.ts';
import { SteamAccountsRepository } from '../../steam/infrastructure/steam-accounts.repository.ts';
import { type CollectionReport, summarizeCollection } from '../domain/collection-report.ts';
import { CollectLibraries } from './collect-libraries.ts';

@Injectable()
export class RunDailyCollection {
  constructor(
    private readonly accounts: SteamAccountsRepository,
    private readonly profiles: SteamProfiles,
    private readonly collectLibraries: CollectLibraries,
  ) {}

  async execute(): Promise<CollectionReport> {
    const steamAccountIds = await this.accounts.listIdsWithMembership();
    await this.profiles.refreshStale(steamAccountIds);
    const outcomes = await this.collectLibraries.execute(steamAccountIds);
    return summarizeCollection([...outcomes.values()]);
  }
}
