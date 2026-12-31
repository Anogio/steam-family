import type { GameReviews, SteamProfile } from '@steam-family/api-types';
import type {
  PurchasableGame,
  SteamContentGateway,
} from '../../src/steam/application/steam-content-gateway.ts';
import {
  type FriendIdsResult,
  type LibraryResult,
  SteamApiError,
  type SteamGame,
  SteamGateway,
  type StoreDescription,
  type StoreDetails,
  type StoreOffer,
  type WishlistResult,
} from '../../src/steam/application/steam-gateway.ts';

type Library = LibraryResult | 'failing';

export function game(appid: number, playtimeForever: number, playtime2weeks?: number): SteamGame {
  return {
    appid,
    name: `Game ${appid}`,
    iconUrl: null,
    playtimeForever,
    playtime2weeks: playtime2weeks ?? null,
  };
}

export function offer(appid: number, changes: Partial<StoreOffer> = {}): StoreOffer {
  return {
    appid,
    name: `Game ${appid}`,
    coverUrl: null,
    isGame: true,
    isDlc: false,
    isFree: false,
    releaseDate: '2020-01-02',
    comingSoon: null,
    packageId: null,
    price: { current: '10,00€', discount: null, isBundle: false },
    reviews: null,
    ...changes,
  };
}

export class FakeSteam extends SteamGateway {
  private readonly libraries = new Map<string, Library>();
  private readonly friends = new Map<string, string[]>();
  /** Account by custom URL name. */
  readonly customUrls = new Map<string, string>();
  private readonly borrowedGames = new Map<string, SteamGame[]>();
  readonly unknownProfiles = new Set<string>();
  profilesFail = false;
  /** Reviews by AppID, or `null` while Steam fails. */
  reviews: Map<number, GameReviews> | null = new Map();
  /** Store details by AppID, or `null` while the store fails. */
  storeDetails: Map<number, StoreDetails> | null = new Map();
  /** Store descriptions by AppID, or `null` while the store fails. */
  descriptions: Map<number, StoreDescription> | null = new Map();
  private readonly wishlists = new Map<string, WishlistResult>();
  /** Offers by AppID, or `null` while the store fails. */
  offers: Map<number, StoreOffer> | null = new Map();
  /** The games of every request for offers, in order. */
  readonly requestedOffers: number[][] = [];
  /** Bytes by AppID, or `null` while Steam fails. */
  installedSizes: Map<number, number> | null = new Map();
  /** Every game whose size was requested, in order. */
  readonly requestedSizes: PurchasableGame[] = [];
  readonly content: SteamContentGateway = {
    getInstalledSizes: async (games) => {
      this.requestedSizes.push(...games);
      if (!this.installedSizes) throw new SteamApiError('Steam could not be reached');
      return this.installedSizes;
    },
  };
  /** Every library request, in order. */
  readonly requestedLibraries: string[] = [];
  /** Runs while a library request is in flight. */
  onLibraryRequest: () => Promise<void> = async () => {};
  /** Runs while a request for reviews is in flight. */
  onReviewsRequest: () => Promise<void> = async () => {};

  reset(): void {
    this.libraries.clear();
    this.friends.clear();
    this.borrowedGames.clear();
    this.customUrls.clear();
    this.unknownProfiles.clear();
    this.profilesFail = false;
    this.reviews = new Map();
    this.storeDetails = new Map();
    this.descriptions = new Map();
    this.wishlists.clear();
    this.offers = new Map();
    this.requestedOffers.length = 0;
    this.installedSizes = new Map();
    this.requestedSizes.length = 0;
    this.requestedLibraries.length = 0;
    this.onLibraryRequest = async () => {};
    this.onReviewsRequest = async () => {};
  }

  owns(steamId64: string, ...games: SteamGame[]): void {
    this.libraries.set(steamId64, { kind: 'available', owned: games, borrowed: [] });
  }

  /** Replaces the games played through family sharing. */
  borrows(steamId64: string, ...games: SteamGame[]): void {
    this.borrowedGames.set(steamId64, games);
  }

  isPrivate(steamId64: string): void {
    this.libraries.set(steamId64, { kind: 'unavailable' });
  }

  fails(steamId64: string): void {
    this.libraries.set(steamId64, 'failing');
  }

  /** Accounts hide their friend list until this is called. */
  hasFriends(steamId64: string, ...friends: string[]): void {
    this.friends.set(steamId64, friends);
  }

  async getFriendIds(steamId64: string): Promise<FriendIdsResult> {
    const steamId64s = this.friends.get(steamId64);
    return steamId64s ? { kind: 'available', steamId64s } : { kind: 'unavailable' };
  }

  async resolveCustomUrl(name: string): Promise<string | undefined> {
    return this.customUrls.get(name);
  }

  async getProfiles(steamId64s: string[]): Promise<SteamProfile[]> {
    if (this.profilesFail) throw new SteamApiError('Steam could not be reached');
    return steamId64s
      .filter((id) => !this.unknownProfiles.has(id))
      .map((id) => ({
        steamId64: id,
        displayName: `Player ${id.slice(-3)}`,
        avatarUrl: null,
        profileUrl: null,
      }));
  }

  async getStoreDetails(appids: number[]): Promise<StoreDetails[]> {
    if (!this.storeDetails) throw new SteamApiError('Steam could not be reached');
    return appids.flatMap((appid) => this.storeDetails?.get(appid) ?? []);
  }

  wishesFor(steamId64: string, ...appids: number[]): void {
    this.wishlists.set(steamId64, { kind: 'available', appids });
  }

  hidesWishlist(steamId64: string): void {
    this.wishlists.set(steamId64, { kind: 'unavailable' });
  }

  sells(...offers: StoreOffer[]): void {
    this.offers = new Map(offers.map((sold) => [sold.appid, sold]));
  }

  async getWishlist(steamId64: string): Promise<WishlistResult> {
    return this.wishlists.get(steamId64) ?? { kind: 'available', appids: [] };
  }

  async getStoreOffers(appids: number[]): Promise<StoreOffer[]> {
    this.requestedOffers.push(appids);
    if (!this.offers) throw new SteamApiError('Steam could not be reached');
    return appids.flatMap((appid) => this.offers?.get(appid) ?? []);
  }

  async getStoreDescriptions(appids: number[]): Promise<StoreDescription[]> {
    if (!this.descriptions) throw new SteamApiError('Steam could not be reached');
    return appids.flatMap((appid) => this.descriptions?.get(appid) ?? []);
  }

  async getReviews(appids: number[]): Promise<GameReviews[]> {
    await this.onReviewsRequest();
    if (!this.reviews) throw new SteamApiError('Steam could not be reached');
    return appids.flatMap((appid) => this.reviews?.get(appid) ?? []);
  }

  async getLibrary(steamId64: string): Promise<LibraryResult> {
    this.requestedLibraries.push(steamId64);
    await this.onLibraryRequest();
    const library = this.libraries.get(steamId64) ?? { kind: 'available', owned: [], borrowed: [] };
    if (library === 'failing') throw new SteamApiError('Steam could not be reached');
    if (library.kind === 'unavailable') return library;
    return { ...library, borrowed: this.borrowedGames.get(steamId64) ?? [] };
  }
}
