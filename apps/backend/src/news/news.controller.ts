import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { NewsPage } from '@steam-family/api-types';
import { FamilyAccessGuard } from '../families/family-access.guard.ts';
import { GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { offsetSchema, ZodPipe } from '../shared/validation.ts';
import { NewsRepository } from './news.repository.ts';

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
    @Query('offset', new ZodPipe(offsetSchema)) offset: number,
  ): Promise<NewsPage> {
    const page = await this.news.list(familyId, offset);
    const appids = page.items.flatMap((item) =>
      item.kind === 'comment' ? item.game.appid : item.appids,
    );
    return { ...page, games: await this.library.listGames(familyId, [...new Set(appids)]) };
  }
}
