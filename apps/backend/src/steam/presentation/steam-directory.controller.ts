import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../../auth/sessions.repository.ts';
import { steamId64Schema, ZodPipe } from '../../shared/validation.ts';
import {
  type FriendList,
  type LibraryAvailability,
  SteamDirectory,
} from '../application/steam-directory.ts';
import type { SteamProfile } from '../application/steam-gateway.ts';

const referencePipe = new ZodPipe(
  z.string({ error: 'reference is required' }).max(300, 'This link is too long'),
);

@Controller('steam')
export class SteamDirectoryController {
  constructor(private readonly directory: SteamDirectory) {}

  @Get('friends')
  friends(@CurrentUser() user: AuthenticatedUser): Promise<FriendList> {
    return this.directory.listFriends(user.steamAccountId);
  }

  @Get('profile')
  profile(@Query('reference', referencePipe) reference: string): Promise<SteamProfile> {
    return this.directory.find(reference);
  }

  @Get('accounts/:steamId64/library-availability')
  libraryAvailability(
    @Param('steamId64', new ZodPipe(steamId64Schema)) steamId64: string,
  ): Promise<LibraryAvailability> {
    return this.directory.getLibraryAvailability(steamId64);
  }
}
