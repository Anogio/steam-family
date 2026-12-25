import { Module } from '@nestjs/common';
import { SteamDirectory } from './application/steam-directory.ts';
import { SteamDirectoryController } from './presentation/steam-directory.controller.ts';
import { SteamModule } from './steam.module.ts';

/** Separate from `SteamModule`, which the worker loads too, because it serves HTTP. */
@Module({
  imports: [SteamModule],
  controllers: [SteamDirectoryController],
  providers: [SteamDirectory],
})
export class SteamDirectoryModule {}
