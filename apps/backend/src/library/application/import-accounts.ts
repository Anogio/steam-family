import { HttpStatus, Injectable } from '@nestjs/common';
import type { SteamProfile } from '@steam-family/api-types';
import { AppError } from '../../shared/errors.ts';
import { type SteamGame, SteamGateway } from '../../steam/application/steam-gateway.ts';
import { SteamAccountsRepository } from '../../steam/infrastructure/steam-accounts.repository.ts';
import { AccountGamesRepository } from '../infrastructure/account-games.repository.ts';

/** Limits the libraries that are downloaded at once, which can be large. */
const MAX_CONCURRENT_REQUESTS = 4;

interface PublicAccount {
  profile: SteamProfile;
  library: { owned: SteamGame[]; borrowed: SteamGame[] };
}

/** Saves Steam accounts with their profile and library, so that they can join a family. */
@Injectable()
export class ImportAccounts {
  constructor(
    private readonly steam: SteamGateway,
    private readonly accounts: SteamAccountsRepository,
    private readonly accountGames: AccountGamesRepository,
  ) {}

  /** Returns the ids of the saved accounts, in the same order. Saves nothing unless every library is public. */
  async execute(steamId64s: string[]): Promise<string[]> {
    const publicAccounts = await this.fetchPublicAccounts(steamId64s);
    const ids: string[] = [];
    for (const { profile, library } of publicAccounts) {
      const { id } = await this.accounts.findOrCreate(profile.steamId64);
      await this.accounts.saveProfile(id, profile);
      await this.accountGames.save(id, library, new Date());
      ids.push(id);
    }
    return ids;
  }

  private async fetchPublicAccounts(steamId64s: string[]): Promise<PublicAccount[]> {
    if (steamId64s.length === 0) return [];
    const profiles = await this.steam.getProfiles(steamId64s);
    const profileById = new Map(profiles.map((profile) => [profile.steamId64, profile]));
    const ordered = steamId64s.map((steamId64) => {
      const profile = profileById.get(steamId64);
      if (profile) return profile;
      throw new AppError(
        HttpStatus.NOT_FOUND,
        'STEAM_ACCOUNT_NOT_FOUND',
        `No Steam account has the SteamID64 ${steamId64}`,
      );
    });
    const accounts: PublicAccount[] = [];
    for (let start = 0; start < ordered.length; start += MAX_CONCURRENT_REQUESTS) {
      const batch = ordered.slice(start, start + MAX_CONCURRENT_REQUESTS);
      accounts.push(...(await Promise.all(batch.map((profile) => this.fetchLibrary(profile)))));
    }
    return accounts;
  }

  private async fetchLibrary(profile: SteamProfile): Promise<PublicAccount> {
    const library = await this.steam.getLibrary(profile.steamId64);
    if (library.kind === 'unavailable') {
      throw new AppError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'LIBRARY_NOT_PUBLIC',
        `${profile.displayName}’s library is not public`,
      );
    }
    return { profile, library };
  }
}
