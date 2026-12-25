import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { BackgroundCollection } from '../library/application/background-collection.ts';
import { type FamilyMember, GetFamilyLibrary } from '../library/application/get-family-library.ts';
import { isSynced } from '../library/domain/library-state.ts';
import { ConflictError, InvalidInputError, NotFoundError } from '../shared/errors.ts';
import { SteamProfiles } from '../steam/application/steam-profiles.ts';
import { isSteamId64 } from '../steam/domain/steam-id.ts';
import { FamiliesRepository, type FamilySummary } from './families.repository.ts';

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
  async create(name: string, creator: AuthenticatedUser): Promise<FamilySummary> {
    const familyId = await this.families.create(name, creator);
    await this.collectIfUnsynced(familyId, creator.steamAccountId);
    return this.get(familyId);
  }

  list(steamAccountId: string): Promise<FamilySummary[]> {
    return this.families.listForAccount(steamAccountId);
  }

  async get(familyId: string): Promise<FamilySummary> {
    const family = await this.families.find(familyId);
    if (!family) throw new NotFoundError('FAMILY_NOT_FOUND', 'Family not found');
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
    if (!isSteamId64(steamId64)) {
      throw new InvalidInputError(
        'INVALID_STEAM_ID',
        'Enter a valid SteamID64: 17 digits, usually starting with 7656119',
      );
    }
    const lookup = await this.profiles.lookUp(steamId64);
    if (lookup.kind === 'not_found') {
      throw new NotFoundError('STEAM_ACCOUNT_NOT_FOUND', 'No Steam account has this SteamID64');
    }
    const profile = lookup.kind === 'found' ? lookup.profile : null;
    const added = await this.families.addMember(familyId, steamId64, profile);
    if (!added) throw new NotFoundError('FAMILY_NOT_FOUND', 'Family not found');

    if (added.created) await this.collectIfUnsynced(familyId, added.steamAccountId);
    return {
      membership: added.created ? 'created' : 'already_member',
      member: await this.library.getMember(familyId, added.steamAccountId),
    };
  }

  async removeMember(familyId: string, steamAccountId: string): Promise<void> {
    const result = await this.families.removeMember(familyId, steamAccountId);
    if (result === 'not_a_member') throw new NotFoundError('MEMBER_NOT_FOUND', 'Member not found');
    if (result === 'last_member') {
      throw new ConflictError(
        'LAST_MEMBER',
        'The last member cannot be removed. Delete the family instead.',
      );
    }
  }

  private async collectIfUnsynced(familyId: string, steamAccountId: string): Promise<void> {
    const { lastSyncStatus, snapshot } = await this.library.getMember(familyId, steamAccountId);
    if (isSynced(lastSyncStatus, snapshot, new Date())) return;
    this.backgroundCollection.start(steamAccountId);
  }
}
