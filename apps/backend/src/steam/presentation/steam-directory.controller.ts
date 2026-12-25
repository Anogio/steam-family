import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../../auth/sessions.repository.ts';
import { ZodPipe } from '../../shared/validation.ts';
import { type FriendList, SteamDirectory } from '../application/steam-directory.ts';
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
}
