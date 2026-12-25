export interface CurrentUser {
  steamAccountId: string;
  steamId64: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface Family {
  id: string;
  name: string;
  memberCount: number;
}

export type LibraryState = 'never_collected' | 'unavailable' | 'collected' | 'empty' | 'stale';

export interface Member {
  steamAccountId: string;
  steamId64: string;
  displayName: string | null;
  avatarUrl: string | null;
  profileUrl: string | null;
  lastSyncStatus: 'success' | 'unavailable' | 'error' | null;
  libraryState: LibraryState;
  /** Whether a background collection is about to update this member's library. */
  isCollecting: boolean;
  snapshot: {
    collectedAt: string;
    gameCount: number;
    /** `false` when Steam reports zero minutes for every game, as it does for private playtime. */
    reportsPlaytime: boolean;
  } | null;
}

/** Of a member who owns the game, or who played it without owning it. */
export interface MemberPlaytime {
  steamAccountId: string;
  isOwned: boolean;
  playtimeForever: number;
  playtime2weeks: number | null;
}

export interface Game {
  appid: number;
  name: string;
  iconUrl: string | null;
  playtimeForever: number;
  playtime2weeks: number | null;
  playtimes: MemberPlaytime[];
  tagIds: string[];
}

export interface Library {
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

export interface AddMemberResult {
  membership: 'created' | 'already_member';
  member: Member;
}
