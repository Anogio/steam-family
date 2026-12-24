import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { HttpConfig } from '../shared/config.ts';
import { SteamModule } from '../steam/steam.module.ts';
import { UsersModule } from '../users/users.module.ts';
import { AuthController } from './auth.controller.ts';
import { AuthGuard } from './auth.guard.ts';
import { AuthService } from './auth.service.ts';
import { OriginGuard } from './origin.guard.ts';
import { SessionsRepository } from './sessions.repository.ts';
import { SteamOpenId } from './steam-openid.ts';

@Module({
  imports: [SteamModule, UsersModule],
  controllers: [AuthController],
  providers: [
    { provide: HttpConfig, useFactory: () => HttpConfig.fromEnv(process.env) },
    SteamOpenId,
    SessionsRepository,
    AuthService,
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [HttpConfig],
})
export class AuthModule {}
