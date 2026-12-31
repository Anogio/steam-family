// What the API sends to the frontend. Types only, so that nothing has to be built.

export type SyncStatus = 'success' | 'unavailable' | 'error';

export interface AccountSummary {
  steamAccountId: string;
  steamId64: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export type CurrentUser = AccountSummary;

export interface Family {
  id: string;
  name: string;
}

/**
 * What is known about a member's library:
 * - `never_collected`: nothing is known, so ownership is unknown.
 * - `unavailable`: Steam withholds the library and there is no earlier data.
 * - `collected`: the latest attempt succeeded and found games.
 * - `empty`: the latest attempt succeeded and Steam reported no games.
 * - `stale`: earlier data exists, but the latest attempt did not succeed.
 */
export type LibraryState = 'never_collected' | 'unavailable' | 'collected' | 'empty' | 'stale';

export interface Member extends AccountSummary {
  profileUrl: string | null;
  lastSyncStatus: SyncStatus | null;
  libraryState: LibraryState;
  /** As of the last successful collection. */
  library: {
    collectedAt: string;
    /** Owned games only. */
    gameCount: number;
    /** `false` when Steam reports zero minutes for every game, as it does for private playtime. */
    reportsPlaytime: boolean;
  } | null;
}

/** Of a member who owns the game, or who played it without owning it. */
export interface MemberPlaytime {
  steamAccountId: string;
  playtimeForever: number;
  playtime2weeks: number | null;
}

export interface GameSummary {
  appid: number;
  /** Falls back to the AppID when Steam provides no name. */
  name: string;
  iconUrl: string | null;
  /** A wide picture. */
  coverUrl: string | null;
}

/** A game with what the family says about it, whether or not anyone has it. */
export interface FamilyGame extends GameSummary {
  /** The first release, on Steam or elsewhere, as `YYYY-MM-DD`. */
  releaseDate: string | null;
  tagIds: string[];
  /** Newest first. */
  comments: Comment[];
}

/** A game in the library. */
export interface Game extends FamilyGame {
  /** Bytes on Windows, or `null` when unknown. */
  installedSize: number | null;
  playtimeForever: number;
  playtime2weeks: number | null;
  playtimes: MemberPlaytime[];
  /** When the game became new to the family, or `null` if it was there from the start. */
  addedAt: string | null;
}

export type SortOrder =
  | 'playtime_desc'
  | 'recent_playtime_desc'
  | 'my_playtime_desc'
  | 'grade_desc'
  | 'added_desc'
  /** By how many members have played the game. */
  | 'player_count_desc';

/** Up to 100 of the games that match a request, in the requested order. */
export interface GamePage {
  games: Game[];
  /** Games that match the search and the filters, on every page. */
  matchCount: number;
  /** Games in the whole library. */
  gameCount: number;
}

/** What Steam's users think of a game. */
export interface GameReviews {
  appid: number;
  /** Steam's own wording, such as "Very Positive". */
  label: string;
  percentPositive: number;
  reviewCount: number;
}

/** Formatted by Steam, with the currency. */
export interface Price {
  current: string;
  discount: {
    percent: number;
    original: string;
    /** Unknown for some discounts. */
    endsAt: string | null;
  } | null;
  /** The game is only sold together with others. */
  isBundle: boolean;
}

/** A game that a member wishes for and that is not in the library. */
export interface WishlistGame extends FamilyGame {
  isDlc: boolean;
  isFree: boolean;
  /** When the game should come out, in Steam's words, or `null` if it is out. */
  comingSoon: string | null;
  /** `null` when the game is free or cannot be bought. */
  price: Price | null;
  reviews: GameReviews | null;
  /** The members who wish for it. */
  wishedBy: string[];
}

export interface Wishlist {
  /** The biggest discounts first, and the games that are not out yet last. */
  games: WishlistGame[];
  /** Members who hide their wishlist. */
  privateMemberIds: string[];
}

/** What a member thinks of a game. Each member has at most one per game and family. */
export interface Comment {
  id: string;
  /** Possibly someone who has left the family since. */
  author: AccountSummary;
  text: string;
  /** From 1 to 10, or `null` when the author gave none. */
  grade: number | null;
  createdAt: string;
}

/** Something that happened in a family. */
export type NewsItem = { id: string; date: string } & (
  | { kind: 'comment'; comment: Comment; game: GameSummary }
  /** Games that were new to the family, grouped by member and day. */
  | { kind: 'games_added'; member: AccountSummary; appids: number[] }
);

/** Up to 20 items, newest first. */
export interface NewsPage {
  items: NewsItem[];
  /** Items that match the request, on every page. */
  itemCount: number;
  /** The games of these items, except those that left the library since. */
  games: Game[];
}

export interface AdvisorStatus {
  /** `false` when this site has no access to a language model. */
  isAvailable: boolean;
}

/** What a user or the advisor said. Only the browser keeps it. */
export interface AdvisorMessage {
  role: 'user' | 'assistant';
  /** The advisor links the games that it suggests: `[Name](game:AppID)`. */
  text: string;
}

/** Games that the advisor suggested, except those that are not there anymore. */
export interface AdvisedGames {
  library: Game[];
  wishlist: WishlistGame[];
}

export interface Tag {
  id: string;
  name: string;
  gameCount: number;
}

export interface SteamProfile {
  steamId64: string;
  displayName: string;
  avatarUrl: string | null;
  profileUrl: string | null;
}

/** `unavailable` means the user's friend list is private on Steam. */
export type FriendList = { kind: 'available'; friends: SteamProfile[] } | { kind: 'unavailable' };

/** `unavailable` means the account does not show its games to everyone. */
export interface LibraryAvailability {
  kind: 'available' | 'unavailable';
}
