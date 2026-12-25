import { Injectable, Logger } from '@nestjs/common';
import type { SteamProfile } from '@steam-family/api-types';
import { describeError } from '../../shared/errors.ts';
import { SteamAccountsRepository } from '../infrastructure/steam-accounts.repository.ts';
import { SteamGateway } from './steam-gateway.ts';

const PROFILE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

@Injectable()
export class SteamProfiles {
  private readonly logger = new Logger(SteamProfiles.name);

  constructor(
    private readonly steam: SteamGateway,
    private readonly accounts: SteamAccountsRepository,
  ) {}

  /** Best effort: signing in works without a name and an avatar. */
  async find(steamId64: string): Promise<SteamProfile | null> {
    try {
      const [profile] = await this.steam.getProfiles([steamId64]);
      return profile ?? null;
    } catch (error) {
      this.logger.warn({ event: 'profile_lookup_failed', reason: describeError(error) });
      return null;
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
