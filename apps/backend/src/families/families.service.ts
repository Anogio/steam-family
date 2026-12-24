import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { CollectLibraries } from '../library/application/collect-libraries.ts';
import { type FamilyMember, GetFamilyLibrary } from '../library/application/get-family-library.ts';
import type { CollectionOutcome } from '../library/domain/collection-report.ts';
import { ConflictError, InvalidInputError, NotFoundError } from '../shared/errors.ts';
import { SteamProfiles } from '../steam/application/steam-profiles.ts';
import { isSteamId64 } from '../steam/domain/steam-id.ts';
import { FamiliesRepository, type FamilySummary } from './families.repository.ts';

export interface MemberCollection {
  member: FamilyMember;
  collection: CollectionOutcome;
}

export type AddMemberResult =
  | ({ membership: 'created' } & MemberCollection)
  | { membership: 'already_member'; member: FamilyMember; collection: null };

@Injectable()
export class FamiliesService {
  constructor(
    private readonly families: FamiliesRepository,
    private readonly profiles: SteamProfiles,
    private readonly collectLibraries: CollectLibraries,
    private readonly library: GetFamilyLibrary,
  ) {}

  /** The creator is a newly added account too, so its library is collected like any other. */
  async create(name: string, creator: AuthenticatedUser): Promise<FamilySummary> {
    const familyId = await this.families.create(name, creator);
    await this.collectLibraries.execute([creator.steamAccountId]);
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

    if (!added.created) {
      const member = await this.library.getMember(familyId, added.steamAccountId);
      return { membership: 'already_member', member, collection: null };
    }
    return { membership: 'created', ...(await this.collect(familyId, added.steamAccountId)) };
  }

  /** Collects again for one member, through the same implementation as every other collection. */
  async collectMember(familyId: string, steamAccountId: string): Promise<MemberCollection> {
    await this.library.getMember(familyId, steamAccountId);
    return this.collect(familyId, steamAccountId);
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

  private async collect(familyId: string, steamAccountId: string): Promise<MemberCollection> {
    const collection = await this.collectLibraries.collectOne(steamAccountId);
    return { member: await this.library.getMember(familyId, steamAccountId), collection };
  }
}
