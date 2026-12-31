import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AdvisorModule } from './advisor/advisor.module.ts';
import { AuthModule } from './auth/auth.module.ts';
import { CommentsModule } from './comments/comments.module.ts';
import { DatabaseModule } from './database/database.module.ts';
import { FamiliesModule } from './families/families.module.ts';
import { LibraryModule } from './library/library.module.ts';
import { NewsModule } from './news/news.module.ts';
import { ErrorFilter } from './shared/error.filter.ts';
import { HealthController } from './shared/health.controller.ts';
import { SteamDirectoryModule } from './steam/steam-directory.module.ts';
import { TagsModule } from './tags/tags.module.ts';
import { WishlistModule } from './wishlist/wishlist.module.ts';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    FamiliesModule,
    LibraryModule,
    NewsModule,
    CommentsModule,
    SteamDirectoryModule,
    TagsModule,
    WishlistModule,
    AdvisorModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: ErrorFilter }],
})
export class AppModule {}
