import { Injectable } from '@nestjs/common';
import type { Game, Wishlist, WishlistGame } from '@steam-family/api-types';
import { GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { SteamWishes } from './steam-wishes.ts';
import { WishlistRepository } from './wishlist.repository.ts';

export interface MemberWishlist {
  isPrivate: boolean;
  games: WishlistGame[];
  /** Games that they wish for and that are in the library. */
  libraryGames: Game[];
}

@Injectable()
export class GetFamilyWishlist {
  constructor(
    private readonly library: GetFamilyLibrary,
    private readonly wishes: SteamWishes,
    private readonly wishlist: WishlistRepository,
  ) {}

  async execute(familyId: string): Promise<Wishlist> {
    const members = await this.library.listMembers(familyId);
    const privateMemberIds: string[] = [];
    const wishedBy = new Map<number, string[]>();
    const wishlists = await Promise.all(
      members.map(async ({ steamAccountId, steamId64 }) => ({
        steamAccountId,
        result: await this.wishes.getWishlist(steamId64),
      })),
    );
    for (const { steamAccountId, result } of wishlists) {
      if (result.kind === 'unavailable') privateMemberIds.push(steamAccountId);
      else {
        for (const appid of new Set(result.appids)) {
          wishedBy.set(appid, [...(wishedBy.get(appid) ?? []), steamAccountId]);
        }
      }
    }

    const missing = await this.wishlist.listMissing(familyId, [...wishedBy.keys()]);
    const gameByAppid = new Map(missing.map((game) => [game.appid, game]));
    const offers = await this.wishes.getOffers([...gameByAppid.keys()]);
    const games = offers.flatMap(({ isGame, packageId: _, ...offer }): WishlistGame[] => {
      const game = gameByAppid.get(offer.appid);
      if (!game || !isGame) return [];
      return [{ ...offer, ...game, iconUrl: null, wishedBy: wishedBy.get(offer.appid) ?? [] }];
    });
    return { games: games.toSorted(compareGames), privateMemberIds };
  }

  /** What one member wishes for, including what someone in the family already has. */
  async forMember(familyId: string, steamAccountId: string): Promise<MemberWishlist> {
    const { games, privateMemberIds } = await this.execute(familyId);
    const members = await this.library.listMembers(familyId);
    const member = members.find((candidate) => candidate.steamAccountId === steamAccountId);
    const wishes = member && (await this.wishes.getWishlist(member.steamId64));
    return {
      isPrivate: privateMemberIds.includes(steamAccountId),
      games: games.filter((game) => game.wishedBy.includes(steamAccountId)),
      libraryGames:
        wishes?.kind === 'available' ? await this.library.listGames(familyId, wishes.appids) : [],
    };
  }
}

function compareGames(a: WishlistGame, b: WishlistGame): number {
  return (
    rank(a) - rank(b) ||
    (b.price?.discount?.percent ?? 0) - (a.price?.discount?.percent ?? 0) ||
    a.name.localeCompare(b.name, 'en', { numeric: true })
  );
}

function rank({ price, isFree, comingSoon }: WishlistGame): number {
  if (price?.discount) return 0;
  if (comingSoon !== null) return 3;
  if (isFree) return 2;
  return price ? 1 : 4;
}
