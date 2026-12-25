import { HttpStatus, Injectable } from '@nestjs/common';
import type { Family } from '@steam-family/api-types';
import type { AuthenticatedUser } from '../auth/sessions.repository.ts';
import { CollectLibraries } from '../library/application/collect-libraries.ts';
import { ImportAccounts } from '../library/application/import-accounts.ts';
import { RefreshStoreDetails } from '../library/application/refresh-store-details.ts';
import { AppError } from '../shared/errors.ts';
import { FamiliesRepository } from './families.repository.ts';

@Injectable()
export class FamiliesService {
  constructor(
    private readonly families: FamiliesRepository,
    private readonly importAccounts: ImportAccounts,
    private readonly collectLibraries: CollectLibraries,
    private readonly refreshStoreDetails: RefreshStoreDetails,
  ) {}

  async create(name: string, creator: AuthenticatedUser, steamId64s: string[]): Promise<Family> {
    const memberIds = await this.importAccounts.execute([...new Set(steamId64s)]);
    // Unlike the people they add, creators may keep their own library private.
    await this.collectLibraries.collectOne(creator.steamAccountId);
    await this.refreshStoreDetails.execute('quick');
    return this.families.create(name, creator, memberIds);
  }

  list(steamAccountId: string): Promise<Family[]> {
    return this.families.listForAccount(steamAccountId);
  }

  async get(familyId: string): Promise<Family> {
    const family = await this.families.find(familyId);
    if (!family) throw familyNotFound();
    return family;
  }

  rename(familyId: string, name: string): Promise<void> {
    return this.families.rename(familyId, name);
  }

  delete(familyId: string): Promise<void> {
    return this.families.delete(familyId);
  }

  /** Adding someone who is already a member only updates their library. */
  async addMember(familyId: string, steamId64: string): Promise<void> {
    const accountIds = await this.importAccounts.execute([steamId64]);
    await this.refreshStoreDetails.execute('quick');
    if (!(await this.families.addMembers(familyId, accountIds))) throw familyNotFound();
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
}

function familyNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'FAMILY_NOT_FOUND', 'Family not found');
}
