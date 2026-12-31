import { Module } from '@nestjs/common';
import { FamilyAccessModule } from '../families/family-access.module.ts';
import { GamesModule } from '../games/games.module.ts';
import { TagsController } from './tags.controller.ts';
import { TagsRepository } from './tags.repository.ts';
import { TagsService } from './tags.service.ts';

@Module({
  imports: [FamilyAccessModule, GamesModule],
  controllers: [TagsController],
  providers: [TagsRepository, TagsService],
  exports: [TagsRepository],
})
export class TagsModule {}
