import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, sql } from 'drizzle-orm';
import {
  DATABASE,
  type Database,
  type Executor,
  isForeignKeyViolation,
} from '../database/database.provider.ts';
import { families, familyMemberships } from '../database/schema/index.ts';
import type { SteamProfile } from '../steam/application/steam-gateway.ts';
import { SteamAccountsRepository } from '../steam/infrastructure/steam-accounts.repository.ts';

export interface FamilySummary {
  id: string;
  name: string;
  createdAt: Date;
  memberCount: number;
}

export interface NewMember {
  steamId64: string;
  /** `null` when Steam could not provide it. */
  profile: SteamProfile | null;
}

export type RemovalResult = 'removed' | 'not_a_member' | 'last_member';

@Injectable()
export class FamiliesRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly accounts: SteamAccountsRepository,
  ) {}

  /** The family appears with all its members at once, or not at all. */
  async create(
    name: string,
    creator: { userId: string; steamAccountId: string },
    members: NewMember[],
  ): Promise<string> {
    return this.db.transaction(async (tx) => {
      const [family] = await tx
        .insert(families)
        .values({ name, createdByUserId: creator.userId })
        .returning({ id: families.id });
      if (!family) throw new Error('Family was not created');
      await tx
        .insert(familyMemberships)
        .values({ familyId: family.id, steamAccountId: creator.steamAccountId });
      // Accounts are always written in the same order, so concurrent creations cannot deadlock.
      const ordered = members.toSorted((a, b) => a.steamId64.localeCompare(b.steamId64));
      for (const member of ordered) await this.insertMember(tx, family.id, member);
      return family.id;
    });
  }

  async listForAccount(steamAccountId: string): Promise<FamilySummary[]> {
    return this.selectSummaries()
      .where(
        sql`${families.id} IN (SELECT family_id FROM family_memberships WHERE steam_account_id = ${steamAccountId})`,
      )
      .groupBy(families.id)
      .orderBy(families.createdAt, families.id);
  }

  async find(familyId: string): Promise<FamilySummary | undefined> {
    const [family] = await this.selectSummaries()
      .where(eq(families.id, familyId))
      .groupBy(families.id);
    return family;
  }

  async rename(familyId: string, name: string): Promise<void> {
    await this.db.update(families).set({ name }).where(eq(families.id, familyId));
  }

  /** Memberships, tags and tag assignments go with it. Steam accounts and snapshots stay. */
  async delete(familyId: string): Promise<void> {
    await this.db.delete(families).where(eq(families.id, familyId));
  }

  async isMember(familyId: string, steamAccountId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: familyMemberships.id })
      .from(familyMemberships)
      .where(
        and(
          eq(familyMemberships.familyId, familyId),
          eq(familyMemberships.steamAccountId, steamAccountId),
        ),
      );
    return rows.length > 0;
  }

  /** Returns `null` if the family was deleted in the meantime. */
  async addMember(
    familyId: string,
    member: NewMember,
  ): Promise<{ steamAccountId: string; created: boolean } | null> {
    try {
      return await this.db.transaction((tx) => this.insertMember(tx, familyId, member));
    } catch (error) {
      if (isForeignKeyViolation(error)) return null;
      throw error;
    }
  }

  async removeMember(familyId: string, steamAccountId: string): Promise<RemovalResult> {
    return this.db.transaction(async (tx) => {
      // Locking the family stops two concurrent removals from emptying it together.
      await tx
        .select({ id: families.id })
        .from(families)
        .where(eq(families.id, familyId))
        .for('update');
      const members = await tx
        .select({ steamAccountId: familyMemberships.steamAccountId })
        .from(familyMemberships)
        .where(eq(familyMemberships.familyId, familyId));
      if (!members.some((member) => member.steamAccountId === steamAccountId)) {
        return 'not_a_member';
      }
      if (members.length === 1) return 'last_member';
      await tx
        .delete(familyMemberships)
        .where(
          and(
            eq(familyMemberships.familyId, familyId),
            eq(familyMemberships.steamAccountId, steamAccountId),
          ),
        );
      return 'removed';
    });
  }

  private async insertMember(
    executor: Executor,
    familyId: string,
    { steamId64, profile }: NewMember,
  ): Promise<{ steamAccountId: string; created: boolean }> {
    const account = await this.accounts.findOrCreate(steamId64, executor);
    if (profile) await this.accounts.saveProfile(account.id, profile, executor);
    const inserted = await executor
      .insert(familyMemberships)
      // `now()` is the same in a whole transaction, which would leave new families unordered.
      .values({ familyId, steamAccountId: account.id, joinedAt: sql`clock_timestamp()` })
      .onConflictDoNothing()
      .returning({ id: familyMemberships.id });
    return { steamAccountId: account.id, created: inserted.length > 0 };
  }

  private selectSummaries() {
    return this.db
      .select({
        id: families.id,
        name: families.name,
        createdAt: families.createdAt,
        memberCount: count(familyMemberships.id),
      })
      .from(families)
      .leftJoin(familyMemberships, eq(familyMemberships.familyId, families.id));
  }
}
