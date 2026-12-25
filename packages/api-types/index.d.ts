// What the API sends to the frontend. Types only, so that nothing has to be built.

export type SyncStatus = 'success' | 'unavailable' | 'error';

export interface CurrentUser {
  steamAccountId: string;
  steamId64: string;
  displayName: string | null;
  avatarUrl: string | null;
}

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

export interface Member {
  steamAccountId: string;
  steamId64: string;
  displayName: string | null;
  avatarUrl: string | null;
  profileUrl: string | null;
  lastSyncStatus: SyncStatus | null;
  libraryState: LibraryState;
  snapshot: {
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

export interface Game {
  appid: number;
  /** Falls back to the AppID when Steam provides no name. */
  name: string;
  iconUrl: string | null;
  playtimeForever: number;
  playtime2weeks: number | null;
  playtimes: MemberPlaytime[];
  tagIds: string[];
}

export type SortOrder = 'playtime_desc' | 'recent_playtime_desc' | 'playtime_asc' | 'name_asc';

export interface Library {
  /** Members whose library is unknown are listed here, so their absence below is explainable. */
  members: Member[];
  games: Game[];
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
