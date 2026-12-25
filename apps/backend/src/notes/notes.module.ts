import { Module } from '@nestjs/common';
import { FamilyAccessModule } from '../families/family-access.module.ts';
import { GamesModule } from '../games/games.module.ts';
import { NotesController } from './notes.controller.ts';
import { NotesRepository } from './notes.repository.ts';

@Module({
  imports: [FamilyAccessModule, GamesModule],
  controllers: [NotesController],
  providers: [NotesRepository],
})
export class NotesModule {}
