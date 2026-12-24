import { Module } from '@nestjs/common';
import { CoreConfig } from '../shared/config.ts';
import { SteamGateway } from './application/steam-gateway.ts';
import { SteamProfiles } from './application/steam-profiles.ts';
import { SteamAccountsRepository } from './infrastructure/steam-accounts.repository.ts';
import { SteamWebApiGateway } from './infrastructure/steam-web-api.gateway.ts';

@Module({
  providers: [
    {
      provide: SteamGateway,
      useFactory: (config: CoreConfig) => new SteamWebApiGateway(config.steamApiKey),
      inject: [CoreConfig],
    },
    SteamAccountsRepository,
    SteamProfiles,
  ],
  exports: [SteamGateway, SteamAccountsRepository, SteamProfiles],
})
export class SteamModule {}
