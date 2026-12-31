import { Module } from '@nestjs/common';
import { FamilyAccessModule } from '../families/family-access.module.ts';
import { LibraryModule } from '../library/library.module.ts';
import { SteamModule } from '../steam/steam.module.ts';
import { GetFamilyWishlist } from './get-family-wishlist.ts';
import { SteamWishes } from './steam-wishes.ts';
import { WishlistController } from './wishlist.controller.ts';
import { WishlistRepository } from './wishlist.repository.ts';

@Module({
  imports: [FamilyAccessModule, LibraryModule, SteamModule],
  controllers: [WishlistController],
  providers: [GetFamilyWishlist, SteamWishes, WishlistRepository],
  exports: [GetFamilyWishlist],
})
export class WishlistModule {}
