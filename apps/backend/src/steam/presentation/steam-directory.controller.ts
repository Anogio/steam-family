import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import type {
  FriendList,
  GameReviews,
  LibraryAvailability,
  SteamProfile,
} from '@steam-family/api-types';
import { z } from 'zod';
import { CurrentUser } from '../../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../../auth/sessions.repository.ts';
import { appidSchema, commaSeparated, steamId64Schema, ZodPipe } from '../../shared/validation.ts';
import { SteamDirectory } from '../application/steam-directory.ts';

const referencePipe = new ZodPipe(
  z.string({ error: 'reference is required' }).max(300, 'This link is too long'),
);

const reviewsQueryPipe = new ZodPipe(
  commaSeparated().pipe(
    z.array(appidSchema).min(1, 'appids is required').max(100, 'Ask for 100 games or fewer'),
  ),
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

  @Get('reviews')
  @Header('Cache-Control', 'private, max-age=3600')
  reviews(@Query('appids', reviewsQueryPipe) appids: number[]): Promise<GameReviews[]> {
    return this.directory.getReviews(appids);
  }
}
