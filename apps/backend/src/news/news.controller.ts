import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { NewsPage } from '@steam-family/api-types';
import { z } from 'zod';
import { FamilyAccessGuard } from '../families/family-access.guard.ts';
import { GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { offsetSchema, ZodPipe } from '../shared/validation.ts';
import { NewsRepository } from './news.repository.ts';

const newsQuerySchema = z.object({
  kind: z.enum(['comment', 'games_added'], { error: 'Unknown kind of news' }).optional(),
  offset: offsetSchema,
});

@Controller('families/:familyId/news')
@UseGuards(FamilyAccessGuard)
export class NewsController {
  constructor(
    private readonly news: NewsRepository,
    private readonly library: GetFamilyLibrary,
  ) {}

  @Get()
  async list(
    @Param('familyId') familyId: string,
    @Query(new ZodPipe(newsQuerySchema)) { offset, kind }: z.infer<typeof newsQuerySchema>,
  ): Promise<NewsPage> {
    const page = await this.news.list(familyId, offset, kind);
    const appids = page.items.flatMap((item) =>
      item.kind === 'comment' ? item.game.appid : item.appids,
    );
    return { ...page, games: await this.library.listGames(familyId, [...new Set(appids)]) };
  }
}
