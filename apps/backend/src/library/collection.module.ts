import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module.ts';
import { SteamModule } from '../steam/steam.module.ts';
import { CollectLibraries } from './application/collect-libraries.ts';
import { RunDailyCollection } from './application/run-daily-collection.ts';
import { SnapshotsRepository } from './infrastructure/snapshots.repository.ts';

/** Kept apart from the library's HTTP API so that the worker loads only what it needs. */
@Module({
  imports: [SteamModule, GamesModule],
  providers: [CollectLibraries, RunDailyCollection, SnapshotsRepository],
  exports: [CollectLibraries, RunDailyCollection],
})
export class CollectionModule {}
