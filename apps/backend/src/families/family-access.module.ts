import { Module } from '@nestjs/common';
import { FamiliesRepository } from './families.repository.ts';
import { FamilyAccessGuard } from './family-access.guard.ts';

@Module({
  providers: [FamiliesRepository, FamilyAccessGuard],
  exports: [FamiliesRepository, FamilyAccessGuard],
})
export class FamilyAccessModule {}
