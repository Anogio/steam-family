import { Module } from '@nestjs/common';
import { SteamModule } from '../steam/steam.module.ts';
import { FamiliesRepository } from './families.repository.ts';
import { FamilyAccessGuard } from './family-access.guard.ts';

@Module({
  imports: [SteamModule],
  providers: [FamiliesRepository, FamilyAccessGuard],
  exports: [FamiliesRepository, FamilyAccessGuard],
})
export class FamilyAccessModule {}
