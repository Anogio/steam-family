export interface SteamProfile {
  steamId64: string;
  displayName: string;
  avatarUrl: string | null;
  profileUrl: string | null;
}

export interface SteamGame {
  appid: number;
  name: string | null;
  iconUrl: string | null;
  /** Minutes. */
  playtimeForever: number;
  /** Minutes, or `null` when Steam does not report it. */
  playtime2weeks: number | null;
}

/** `unavailable` means Steam answered but withheld the library, which is never an empty library. */
export type LibraryResult =
  | {
      kind: 'available';
      owned: SteamGame[];
      /** Games played through family sharing. */
      borrowed: SteamGame[];
    }
  | { kind: 'unavailable' };

/** Total playtime on one game, in minutes. */
export interface GamePlaytime {
  appid: number;
  playtimeForever: number;
}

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
  /** Everything the API key's owner ever played, borrowed games included. Steam never says who. */
  abstract getKeyOwnerPlaytime(): Promise<GamePlaytime[]>;
}
