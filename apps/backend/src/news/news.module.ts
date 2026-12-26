import { Module } from '@nestjs/common';
import { FamilyAccessModule } from '../families/family-access.module.ts';
import { LibraryModule } from '../library/library.module.ts';
import { NewsController } from './news.controller.ts';
import { NewsRepository } from './news.repository.ts';

@Module({
  imports: [FamilyAccessModule, LibraryModule],
  controllers: [NewsController],
  providers: [NewsRepository],
})
export class NewsModule {}
