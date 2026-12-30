import { Injectable } from '@nestjs/common';
import { ExpiringCache } from '../shared/expiring-cache.ts';
import {
  SteamGateway,
  type StoreOffer,
  type WishlistResult,
} from '../steam/application/steam-gateway.ts';

const MAX_AGE_MS = 10 * 60 * 1000;
const GAMES_PER_REQUEST = 100;

/** Wishlists and prices change often, so they come from Steam and are only kept for some minutes. */
@Injectable()
export class SteamWishes {
  private readonly wishlists = new ExpiringCache<string, WishlistResult>(MAX_AGE_MS);
  /** `null` for games that left the store. */
  private readonly offers = new ExpiringCache<number, StoreOffer | null>(MAX_AGE_MS);

  constructor(private readonly steam: SteamGateway) {}

  async getWishlist(steamId64: string): Promise<WishlistResult> {
    const known = this.wishlists.get(steamId64);
    if (known) return known;
    const wishlist = await this.steam.getWishlist(steamId64);
    this.wishlists.set(steamId64, wishlist);
    return wishlist;
  }

  /** Leaves out the games that left the store. */
  async getOffers(appids: number[]): Promise<StoreOffer[]> {
    const offers = new Map(appids.map((appid) => [appid, this.offers.get(appid)]));
    const missing = appids.filter((appid) => offers.get(appid) === undefined);
    // One request at a time: the store soon refuses more.
    for (let start = 0; start < missing.length; start += GAMES_PER_REQUEST) {
      const batch = missing.slice(start, start + GAMES_PER_REQUEST);
      const found = new Map(
        (await this.steam.getStoreOffers(batch)).map((offer) => [offer.appid, offer]),
      );
      for (const appid of batch) {
        const offer = found.get(appid) ?? null;
        offers.set(appid, offer);
        this.offers.set(appid, offer);
      }
    }
    return [...offers.values()].flatMap((offer) => offer ?? []);
  }

  clear(): void {
    this.wishlists.clear();
    this.offers.clear();
  }
}
