import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../../shared/errors.ts';
import { type AccountReference, parseAccountReference } from '../domain/account-reference.ts';
import { isSteamId64 } from '../domain/steam-id.ts';
import { SteamAccountsRepository } from '../infrastructure/steam-accounts.repository.ts';
import { SteamGateway, type SteamProfile } from './steam-gateway.ts';

export type FriendList = { kind: 'available'; friends: SteamProfile[] } | { kind: 'unavailable' };

export interface LibraryAvailability {
  kind: 'available' | 'unavailable';
}

/** Finds accounts to add to a family. Steam offers no search by display name. */
@Injectable()
export class SteamDirectory {
  constructor(
    private readonly steam: SteamGateway,
    private readonly accounts: SteamAccountsRepository,
  ) {}

  async listFriends(steamAccountId: string): Promise<FriendList> {
    const account = await this.accounts.findById(steamAccountId);
    if (!account) {
      throw new AppError(
        HttpStatus.NOT_FOUND,
        'STEAM_ACCOUNT_NOT_FOUND',
        'Steam account not found',
      );
    }
    const list = await this.steam.getFriendIds(account.steamId64);
    if (list.kind === 'unavailable') return list;
    const friends = await this.steam.getProfiles(list.steamId64s);
    return {
      kind: 'available',
      friends: friends.toSorted((a, b) => a.displayName.localeCompare(b.displayName, 'en')),
    };
  }

  async find(text: string): Promise<SteamProfile> {
    const reference = parseAccountReference(text);
    if (!reference) {
      throw new AppError(
        HttpStatus.BAD_REQUEST,
        'INVALID_ACCOUNT_REFERENCE',
        'Enter a Steam profile link, a custom URL name or a SteamID64',
      );
    }
    const profile = await this.fetchProfile(reference);
    if (!profile) {
      throw new AppError(
        HttpStatus.NOT_FOUND,
        'STEAM_ACCOUNT_NOT_FOUND',
        'No Steam account matches this',
      );
    }
    return profile;
  }

  /** Asks Steam every time, because owners change their privacy settings. */
  async getLibraryAvailability(steamId64: string): Promise<LibraryAvailability> {
    if (!isSteamId64(steamId64)) {
      throw new AppError(HttpStatus.BAD_REQUEST, 'INVALID_STEAM_ID', 'Enter a valid SteamID64');
    }
    const { kind } = await this.steam.getLibrary(steamId64);
    return { kind };
  }

  private async fetchProfile(reference: AccountReference): Promise<SteamProfile | undefined> {
    const steamId64 =
      reference.kind === 'steam_id'
        ? reference.steamId64
        : await this.steam.resolveCustomUrl(reference.name);
    if (!steamId64) return undefined;
    const [profile] = await this.steam.getProfiles([steamId64]);
    return profile;
  }
}
