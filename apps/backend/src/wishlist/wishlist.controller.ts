import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import type { Wishlist } from '@steam-family/api-types';
import { FamilyAccessGuard } from '../families/family-access.guard.ts';
import { GetFamilyWishlist } from './get-family-wishlist.ts';

@Controller('families/:familyId/wishlist')
@UseGuards(FamilyAccessGuard)
export class WishlistController {
  constructor(private readonly wishlist: GetFamilyWishlist) {}

  @Get()
  get(@Param('familyId') familyId: string): Promise<Wishlist> {
    return this.wishlist.execute(familyId);
  }
}
