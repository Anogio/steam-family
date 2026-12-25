import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { Game, Library } from '@steam-family/api-types';
import { z } from 'zod';
import { FamilyAccessGuard } from '../../families/family-access.guard.ts';
import { appidPipe, ZodPipe } from '../../shared/validation.ts';
import { GetFamilyLibrary } from '../application/get-family-library.ts';

const libraryQuerySchema = z.object({
  sort: z
    .enum(['playtime_desc', 'recent_playtime_desc', 'playtime_asc', 'name_asc'], {
      error: 'Unknown sort order',
    })
    .default('playtime_desc'),
  /** Comma-separated tag IDs. */
  tags: z
    .string()
    .default('')
    .transform((value) => [...new Set(value.split(',').filter(Boolean))])
    .pipe(z.array(z.guid('Invalid tag identifier')).max(50, 'Too many tags')),
});

@Controller('families/:familyId/library')
@UseGuards(FamilyAccessGuard)
export class LibraryController {
  constructor(private readonly library: GetFamilyLibrary) {}

  @Get()
  getLibrary(
    @Param('familyId') familyId: string,
    @Query(new ZodPipe(libraryQuerySchema)) query: z.infer<typeof libraryQuerySchema>,
  ): Promise<Library> {
    return this.library.getLibrary(familyId, { sort: query.sort, tagIds: query.tags });
  }

  @Get(':appid')
  getGame(
    @Param('familyId') familyId: string,
    @Param('appid', appidPipe) appid: number,
  ): Promise<Game> {
    return this.library.getGame(familyId, appid);
  }
}
