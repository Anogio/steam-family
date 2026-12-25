import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../shared/errors.ts';
import { SteamAccountsRepository } from '../infrastructure/steam-accounts.repository.ts';
import { SteamGateway, type SteamProfile } from './steam-gateway.ts';

const PROFILE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export type ProfilesLookup =
  /** Accounts that do not exist are absent. */
  { kind: 'answered'; profiles: Map<string, SteamProfile> } | { kind: 'steam_unreachable' };

export type ProfileLookup =
  { kind: 'found'; profile: SteamProfile } | { kind: 'not_found' } | { kind: 'steam_unreachable' };

@Injectable()
export class SteamProfiles {
  private readonly logger = new Logger(SteamProfiles.name);

  constructor(
    private readonly steam: SteamGateway,
    private readonly accounts: SteamAccountsRepository,
  ) {}

  async lookUp(steamId64: string): Promise<ProfileLookup> {
    const lookup = await this.lookUpAll([steamId64]);
    if (lookup.kind === 'steam_unreachable') return lookup;
    const profile = lookup.profiles.get(steamId64);
    return profile ? { kind: 'found', profile } : { kind: 'not_found' };
  }

  async lookUpAll(steamId64s: string[]): Promise<ProfilesLookup> {
    try {
      const profiles = await this.steam.getProfiles(steamId64s);
      return {
        kind: 'answered',
        profiles: new Map(profiles.map((profile) => [profile.steamId64, profile])),
      };
    } catch (error) {
      this.logger.warn({ event: 'profile_lookup_failed', reason: describeError(error) });
      return { kind: 'steam_unreachable' };
    }
  }

  /** Best effort: an outdated name or avatar is not worth failing the caller for. */
  async refreshStale(steamAccountIds: string[]): Promise<void> {
    try {
      const staleBefore = new Date(Date.now() - PROFILE_MAX_AGE_MS);
      const stale = await this.accounts.listWithStaleProfile(steamAccountIds, staleBefore);
      if (stale.length === 0) return;
      const profiles = await this.steam.getProfiles(stale.map((account) => account.steamId64));
      const idBySteamId64 = new Map(stale.map((account) => [account.steamId64, account.id]));
      for (const profile of profiles) {
        const id = idBySteamId64.get(profile.steamId64);
        if (id) await this.accounts.saveProfile(id, profile);
      }
    } catch (error) {
      this.logger.warn({ event: 'profile_refresh_failed', reason: describeError(error) });
    }
  }
}
