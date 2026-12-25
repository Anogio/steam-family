import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { BackgroundCollection } from '../library/application/background-collection.ts';
import { type FamilyMember, GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { isSynced } from '../library/domain/library-state.ts';
import { AppError } from '../shared/errors.ts';
import { SteamProfiles } from '../steam/application/steam-profiles.ts';
import { isSteamId64 } from '../steam/domain/steam-id.ts';
import { FamiliesRepository, type FamilySummary, type NewMember } from './families.repository.ts';

export interface AddMemberResult {
  membership: 'created' | 'already_member';
  member: FamilyMember;
}

@Injectable()
export class FamiliesService {
  constructor(
    private readonly families: FamiliesRepository,
    private readonly profiles: SteamProfiles,
    private readonly backgroundCollection: BackgroundCollection,
    private readonly library: GetFamilyLibrary,
  ) {}

  /** The creator is a newly added account too, so its library is collected like any other. */
  async create(
    name: string,
    creator: AuthenticatedUser,
    steamId64s: string[],
  ): Promise<FamilySummary> {
    const members = await this.resolveMembers([...new Set(steamId64s)]);
    const familyId = await this.families.create(name, creator, members);
    this.collectUnsynced(await this.library.listMembers(familyId));
    return this.get(familyId);
  }

  list(steamAccountId: string): Promise<FamilySummary[]> {
    return this.families.listForAccount(steamAccountId);
  }

  async get(familyId: string): Promise<FamilySummary> {
    const family = await this.families.find(familyId);
    if (!family) throw new AppError(HttpStatus.NOT_FOUND, 'FAMILY_NOT_FOUND', 'Family not found');
    return family;
  }

  async rename(familyId: string, name: string): Promise<FamilySummary> {
    await this.families.rename(familyId, name);
    return this.get(familyId);
  }

  delete(familyId: string): Promise<void> {
    return this.families.delete(familyId);
  }

  async addMember(familyId: string, steamId64: string): Promise<AddMemberResult> {
    const [newMember] = await this.resolveMembers([steamId64]);
    const added = newMember && (await this.families.addMember(familyId, newMember));
    if (!added) throw new AppError(HttpStatus.NOT_FOUND, 'FAMILY_NOT_FOUND', 'Family not found');

    if (added.created) {
      this.collectUnsynced([await this.library.getMember(familyId, added.steamAccountId)]);
    }
    return {
      membership: added.created ? 'created' : 'already_member',
      member: await this.library.getMember(familyId, added.steamAccountId),
    };
  }

  async removeMember(familyId: string, steamAccountId: string): Promise<void> {
    const result = await this.families.removeMember(familyId, steamAccountId);
    if (result === 'not_a_member') {
      throw new AppError(HttpStatus.NOT_FOUND, 'MEMBER_NOT_FOUND', 'Member not found');
    }
    if (result === 'last_member') {
      throw new AppError(
        HttpStatus.CONFLICT,
        'LAST_MEMBER',
        'The last member cannot be removed. Delete the family instead.',
      );
    }
  }

  /** When Steam is unreachable, accounts are accepted without knowing whether they exist. */
  private async resolveMembers(steamId64s: string[]): Promise<NewMember[]> {
    if (!steamId64s.every(isSteamId64)) {
      throw new AppError(
        HttpStatus.BAD_REQUEST,
        'INVALID_STEAM_ID',
        'Enter a valid SteamID64: 17 digits, usually starting with 7656119',
      );
    }
    if (steamId64s.length === 0) return [];
    const lookup = await this.profiles.lookUpAll(steamId64s);
    return steamId64s.map((steamId64) => {
      if (lookup.kind === 'steam_unreachable') return { steamId64, profile: null };
      const profile = lookup.profiles.get(steamId64);
      if (!profile) {
        throw new AppError(
          HttpStatus.NOT_FOUND,
          'STEAM_ACCOUNT_NOT_FOUND',
          `No Steam account has the SteamID64 ${steamId64}`,
        );
      }
      return { steamId64, profile };
    });
  }

  private collectUnsynced(members: FamilyMember[]): void {
    const now = new Date();
    for (const { steamAccountId, lastSyncStatus, snapshot } of members) {
      if (!isSynced(lastSyncStatus, snapshot, now)) this.backgroundCollection.start(steamAccountId);
    }
  }
}
