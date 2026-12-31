import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.ts';
import { FamilyAccessModule } from '../families/family-access.module.ts';
import { LibraryModule } from '../library/library.module.ts';
import { HttpConfig } from '../shared/config.ts';
import { SteamModule } from '../steam/steam.module.ts';
import { TagsModule } from '../tags/tags.module.ts';
import { WishlistModule } from '../wishlist/wishlist.module.ts';
import { AdvisorController } from './advisor.controller.ts';
import { Advisor } from './advisor.ts';
import { ADVISOR_MODEL, createAdvisorModel } from './advisor-model.ts';
import { AdvisorTools } from './advisor-tools.ts';
import { AdvisorUsageRepository } from './advisor-usage.repository.ts';

@Module({
  imports: [AuthModule, FamilyAccessModule, LibraryModule, SteamModule, TagsModule, WishlistModule],
  controllers: [AdvisorController],
  providers: [
    Advisor,
    AdvisorTools,
    AdvisorUsageRepository,
    { provide: ADVISOR_MODEL, useFactory: createAdvisorModel, inject: [HttpConfig] },
  ],
})
export class AdvisorModule {}
