import { Module } from '@nestjs/common';
import { FamilyAccessModule } from '../families/family-access.module.ts';
import { NewsController } from './news.controller.ts';
import { NewsRepository } from './news.repository.ts';

@Module({
  imports: [FamilyAccessModule],
  controllers: [NewsController],
  providers: [NewsRepository],
})
export class NewsModule {}
