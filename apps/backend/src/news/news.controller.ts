import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { NewsPage } from '@steam-family/api-types';
import { FamilyAccessGuard } from '../families/family-access.guard.ts';
import { offsetSchema, ZodPipe } from '../shared/validation.ts';
import { NewsRepository } from './news.repository.ts';

@Controller('families/:familyId/news')
@UseGuards(FamilyAccessGuard)
export class NewsController {
  constructor(private readonly news: NewsRepository) {}

  @Get()
  list(
    @Param('familyId') familyId: string,
    @Query('offset', new ZodPipe(offsetSchema)) offset: number,
  ): Promise<NewsPage> {
    return this.news.list(familyId, offset);
  }
}
