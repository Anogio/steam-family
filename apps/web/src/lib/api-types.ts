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
  snapshot: {
    collectedAt: string;
    gameCount: number;
    /** `false` when Steam reports zero minutes for every game, as it does for private playtime. */
    reportsPlaytime: boolean;
  } | null;
}

export interface GameOwner {
  steamAccountId: string;
  playtimeForever: number;
  playtime2weeks: number | null;
}

export interface Game {
  appid: number;
  name: string;
  iconUrl: string | null;
  playtimeForever: number;
  playtime2weeks: number | null;
  owners: GameOwner[];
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

export interface Collection {
  kind: 'success' | 'unavailable' | 'error' | 'already_running';
}

export interface AddMemberResult {
  membership: 'created' | 'already_member';
  member: Member;
  collection: Collection | null;
}
