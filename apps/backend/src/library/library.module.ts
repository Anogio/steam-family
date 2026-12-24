import { Module } from '@nestjs/common';
import { FamilyAccessModule } from '../families/family-access.module.ts';
import { GetFamilyLibrary } from './application/get-family-library.ts';
import { LibraryRepository } from './infrastructure/library.repository.ts';
import { LibraryController } from './presentation/library.controller.ts';

@Module({
  imports: [FamilyAccessModule],
  controllers: [LibraryController],
  providers: [GetFamilyLibrary, LibraryRepository],
  exports: [GetFamilyLibrary],
})
export class LibraryModule {}
