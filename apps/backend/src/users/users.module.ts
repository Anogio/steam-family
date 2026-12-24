import { Module } from '@nestjs/common';
import { SteamModule } from '../steam/steam.module.ts';
import { UsersRepository } from './users.repository.ts';

@Module({ imports: [SteamModule], providers: [UsersRepository], exports: [UsersRepository] })
export class UsersModule {}
