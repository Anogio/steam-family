import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module.ts';
import { SteamModule } from '../steam/steam.module.ts';
import { CollectLibraries } from './application/collect-libraries.ts';
import { ImportAccounts } from './application/import-accounts.ts';
import { RefreshInstalledSizes } from './application/refresh-installed-sizes.ts';
import { RefreshStoreDetails } from './application/refresh-store-details.ts';
import { RunDailyCollection } from './application/run-daily-collection.ts';
import { AccountGamesRepository } from './infrastructure/account-games.repository.ts';

/** Kept apart from the library's HTTP API so that the worker loads only what it needs. */
@Module({
  imports: [SteamModule, GamesModule],
  providers: [
    CollectLibraries,
    ImportAccounts,
    RefreshInstalledSizes,
    RefreshStoreDetails,
    RunDailyCollection,
    AccountGamesRepository,
  ],
  exports: [CollectLibraries, ImportAccounts, RefreshStoreDetails, RunDailyCollection],
})
export class CollectionModule {}
