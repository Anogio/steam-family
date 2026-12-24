import {
  type OwnedGame,
  type OwnedGamesResult,
  SteamApiError,
  SteamGateway,
  type SteamProfile,
} from '../../src/steam/application/steam-gateway.ts';

type Library = OwnedGamesResult | 'failing';

export function game(appid: number, playtimeForever: number, playtime2weeks?: number): OwnedGame {
  return {
    appid,
    name: `Game ${appid}`,
    iconUrl: null,
    playtimeForever,
    playtime2weeks: playtime2weeks ?? null,
  };
}

export class FakeSteam extends SteamGateway {
  private readonly libraries = new Map<string, Library>();
  readonly unknownProfiles = new Set<string>();
  profilesFail = false;
  /** Every library request, in order. */
  readonly requestedLibraries: string[] = [];
  /** Runs while a library request is in flight. */
  onLibraryRequest: () => Promise<void> = async () => {};

  reset(): void {
    this.libraries.clear();
    this.unknownProfiles.clear();
    this.profilesFail = false;
    this.requestedLibraries.length = 0;
    this.onLibraryRequest = async () => {};
  }

  owns(steamId64: string, ...games: OwnedGame[]): void {
    this.libraries.set(steamId64, { kind: 'available', games });
  }

  isPrivate(steamId64: string): void {
    this.libraries.set(steamId64, { kind: 'unavailable' });
  }

  fails(steamId64: string): void {
    this.libraries.set(steamId64, 'failing');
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

  async getOwnedGames(steamId64: string): Promise<OwnedGamesResult> {
    this.requestedLibraries.push(steamId64);
    await this.onLibraryRequest();
    const library = this.libraries.get(steamId64) ?? { kind: 'available', games: [] };
    if (library === 'failing') throw new SteamApiError('Steam could not be reached');
    return library;
  }
}
