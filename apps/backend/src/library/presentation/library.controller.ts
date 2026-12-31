import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { Game, GamePage } from '@steam-family/api-types';
import { z } from 'zod';
import { CurrentUser } from '../../auth/auth.guard.ts';
import type { AuthenticatedUser } from '../../auth/sessions.repository.ts';
import { FamilyAccessGuard } from '../../families/family-access.guard.ts';
import { appidPipe, commaSeparated, offsetSchema, ZodPipe } from '../../shared/validation.ts';
import { type GameSearch, gameSearchSchema } from '../application/game-search.ts';
import { GetFamilyLibrary } from '../application/get-family-library.ts';

const flagSchema = z
  .enum(['true', 'false'], { error: 'Use true or false' })
  .default('false')
  .transform((value) => value === 'true');

/** In an address, everything is text. */
const gameQuerySchema = z
  .looseObject({
    tags: commaSeparated(),
    untagged: flagSchema,
    unplayedByMe: flagSchema,
    ownedByMe: flagSchema,
    offset: offsetSchema,
  })
  .transform(({ tags, ...query }): z.input<typeof gameSearchSchema> => ({ ...query, tagIds: tags }))
  .pipe(gameSearchSchema);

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
    @Query(new ZodPipe(gameQuerySchema)) query: GameSearch,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<GamePage> {
    return this.library.searchGames(familyId, user.steamAccountId, query);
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
