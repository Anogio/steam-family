import type { GameReviews, Price, SteamProfile } from '@steam-family/api-types';

export interface SteamGame {
  appid: number;
  name: string | null;
  iconUrl: string | null;
  /** Minutes. */
  playtimeForever: number;
  /** Minutes, or `null` when Steam does not report it. */
  playtime2weeks: number | null;
}

/** `quick` when someone is waiting, `patient` to outlast a refusal of the store. */
export type Patience = 'quick' | 'patient';

export interface StoreDetails {
  appid: number;
  coverUrl: string | null;
  /** `false` for demos and tools. */
  isGame: boolean;
  /** `YYYY-MM-DD`. */
  releaseDate: string | null;
  /** What a buyer gets, if the store sells the game. */
  packageId: number | null;
}

/** What the store shows to someone who considers buying a game. */
export interface StoreOffer extends StoreDetails {
  name: string;
  isDlc: boolean;
  isFree: boolean;
  /** When the game should come out, or `null` if it is out. */
  comingSoon: string | null;
  price: Price | null;
  reviews: GameReviews | null;
}

/** What the store says about how a game plays. */
export interface StoreDescription {
  appid: number;
  name: string;
  summary: string | null;
  developers: string[];
  /** Genres, themes and moods, as players voted, the most fitting first. */
  steamTags: string[];
  /** Such as "Single-player" or "Online Co-op". */
  playModes: string[];
  controllerSupport: 'full' | 'partial' | null;
  steamDeck: 'verified' | 'playable' | 'unsupported' | null;
  /** Whether members of the same Steam Families group can borrow it. */
  canBeBorrowed: boolean;
}

/** `unavailable` means the account hides its wishlist. */
export type WishlistResult = { kind: 'available'; appids: number[] } | { kind: 'unavailable' };

/** `unavailable` means Steam answered but withheld the library, which is never an empty library. */
export type LibraryResult =
  | {
      kind: 'available';
      owned: SteamGame[];
      /** Games played through family sharing. Never contains an owned game. */
      borrowed: SteamGame[];
    }
  | { kind: 'unavailable' };

/** `unavailable` means the account hides its friend list. */
export type FriendIdsResult = { kind: 'available'; steamId64s: string[] } | { kind: 'unavailable' };

/** Steam could not be reached, or its answer could not be trusted. */
export class SteamApiError extends Error {
  override readonly name = 'SteamApiError';
}

export abstract class SteamGateway {
  /** Profiles that do not exist are absent from the result. */
  abstract getProfiles(steamId64s: string[]): Promise<SteamProfile[]>;
  abstract getFriendIds(steamId64: string): Promise<FriendIdsResult>;
  /** Returns the SteamID64 of the account that uses this custom URL name. */
  abstract resolveCustomUrl(name: string): Promise<string | undefined>;
  abstract getLibrary(steamId64: string): Promise<LibraryResult>;
  abstract getWishlist(steamId64: string): Promise<WishlistResult>;
  /** At most 100 games at once. Those that left the store are absent from the result. */
  abstract getStoreDetails(appids: number[], patience: Patience): Promise<StoreDetails[]>;
  /** At most 100 games at once. Those that left the store are absent from the result. */
  abstract getStoreOffers(appids: number[]): Promise<StoreOffer[]>;
  /** At most 100 games at once. Those that left the store are absent from the result. */
  abstract getStoreDescriptions(appids: number[]): Promise<StoreDescription[]>;
  /** At most 100 games at once. Games without reviews are absent from the result. */
  abstract getReviews(appids: number[]): Promise<GameReviews[]>;
}
