import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { Game, GamePage } from '@steam-family/api-types';
import { z } from 'zod';
import { CurrentUser } from '../../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../../auth/sessions.repository.ts';
import { FamilyAccessGuard } from '../../families/family-access.guard.ts';
import {
  appidPipe,
  commaSeparated,
  offsetSchema,
  storableText,
  ZodPipe,
} from '../../shared/validation.ts';
import { GetFamilyLibrary } from '../application/get-family-library.ts';

const flagSchema = z
  .enum(['true', 'false'], { error: 'Use true or false' })
  .default('false')
  .transform((value) => value === 'true');

const gameQuerySchema = z.object({
  search: storableText()
    .pipe(z.string().trim().max(200, 'Search for 200 characters or fewer'))
    .default(''),
  sort: z
    .enum(
      ['playtime_desc', 'recent_playtime_desc', 'grade_desc', 'added_desc', 'player_count_desc'],
      { error: 'Unknown sort order' },
    )
    .default('recent_playtime_desc'),
  tags: commaSeparated().pipe(z.array(z.guid('Invalid tag identifier')).max(50, 'Too many tags')),
  untagged: flagSchema,
  unplayedByMe: flagSchema,
  offset: offsetSchema,
});

const discoverQuerySchema = z.object({
  seed: z.coerce.number('Invalid seed').int('Invalid seed').min(0, 'Invalid seed'),
});

@Controller('families/:familyId/library')
@UseGuards(FamilyAccessGuard)
export class LibraryController {
  constructor(private readonly library: GetFamilyLibrary) {}

  @Get()
  findGames(
    @Param('familyId') familyId: string,
    @Query(new ZodPipe(gameQuerySchema)) query: z.infer<typeof gameQuerySchema>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<GamePage> {
    const { tags, unplayedByMe, ...rest } = query;
    return this.library.findGames(familyId, {
      ...rest,
      tagIds: tags,
      unplayedBy: unplayedByMe ? user.steamAccountId : undefined,
    });
  }

  @Get('discover')
  discoverGames(
    @Param('familyId') familyId: string,
    @Query(new ZodPipe(discoverQuerySchema)) { seed }: z.infer<typeof discoverQuerySchema>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<GamePage> {
    return this.library.discoverGames(familyId, user.steamAccountId, seed);
  }

  @Get(':appid')
  getGame(
    @Param('familyId') familyId: string,
    @Param('appid', appidPipe) appid: number,
  ): Promise<Game> {
    return this.library.getGame(familyId, appid);
  }
}
