import { Module } from '@nestjs/common';
import { CollectionModule } from '../library/collection.module.ts';
import { LibraryModule } from '../library/library.module.ts';
import { SteamModule } from '../steam/steam.module.ts';
import { FamiliesController } from './families.controller.ts';
import { FamiliesService } from './families.service.ts';
import { FamilyAccessModule } from './family-access.module.ts';
import { MembersController } from './members.controller.ts';

@Module({
  imports: [FamilyAccessModule, SteamModule, CollectionModule, LibraryModule],
  controllers: [FamiliesController, MembersController],
  providers: [FamiliesService],
})
export class FamiliesModule {}
