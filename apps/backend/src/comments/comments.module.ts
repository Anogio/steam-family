import { Module } from '@nestjs/common';
import { FamilyAccessModule } from '../families/family-access.module.ts';
import { GamesModule } from '../games/games.module.ts';
import { CommentsController } from './comments.controller.ts';
import { CommentsRepository } from './comments.repository.ts';

@Module({
  imports: [FamilyAccessModule, GamesModule],
  controllers: [CommentsController],
  providers: [CommentsRepository],
})
export class CommentsModule {}
