import { Module } from '@nestjs/common';
import { SteamModule } from '../steam/steam.module.ts';
import { GamesRepository } from './games.repository.ts';
import { KnownGames } from './known-games.ts';

@Module({
  imports: [SteamModule],
  providers: [GamesRepository, KnownGames],
  exports: [GamesRepository, KnownGames],
})
export class GamesModule {}
