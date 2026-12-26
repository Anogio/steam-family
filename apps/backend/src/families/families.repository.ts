import { Inject, Injectable } from '@nestjs/common';
import type { Family } from '@steam-family/api-types';
import { and, eq, sql } from 'drizzle-orm';
import {
  DATABASE,
  type Database,
  type Executor,
  isForeignKeyViolation,
} from '../database/database.provider.ts';
import { families, familyMemberships } from '../database/schema/index.ts';

type RemovalResult = 'removed' | 'not_a_member' | 'last_member';

@Injectable()
export class FamiliesRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** The family appears with all its members at once, or not at all. */
  async create(
    name: string,
    creator: { userId: string; steamAccountId: string },
    memberIds: string[],
  ): Promise<Family> {
    return this.db.transaction(async (tx) => {
      const [family] = await tx
        .insert(families)
        .values({ name, createdByUserId: creator.userId })
        .returning({ id: families.id, name: families.name });
      if (!family) throw new Error('Family was not created');
      await insertMemberships(tx, family.id, [creator.steamAccountId, ...memberIds]);
      return family;
    });
  }

  /** The first family joined comes first: it is the one that opens by default. */
  async listForAccount(steamAccountId: string): Promise<Family[]> {
    return this.db
      .select({ id: families.id, name: families.name })
      .from(families)
      .innerJoin(familyMemberships, eq(familyMemberships.familyId, families.id))
      .where(eq(familyMemberships.steamAccountId, steamAccountId))
      .orderBy(familyMemberships.joinedAt, families.id);
  }

  async find(familyId: string): Promise<Family | undefined> {
    const [family] = await this.db
      .select({ id: families.id, name: families.name })
      .from(families)
      .where(eq(families.id, familyId));
    return family;
  }

  async rename(familyId: string, name: string): Promise<void> {
    await this.db.update(families).set({ name }).where(eq(families.id, familyId));
  }

  /** Memberships, tags and tag assignments go with it. Steam accounts and their games stay. */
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

  /** Returns `false` if the family was deleted in the meantime. */
  async addMembers(familyId: string, steamAccountIds: string[]): Promise<boolean> {
    try {
      await insertMemberships(this.db, familyId, steamAccountIds);
      return true;
    } catch (error) {
      if (isForeignKeyViolation(error)) return false;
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
}

async function insertMemberships(
  executor: Executor,
  familyId: string,
  steamAccountIds: string[],
): Promise<void> {
  for (const steamAccountId of steamAccountIds) {
    await executor
      .insert(familyMemberships)
      // `now()` is the same in a whole transaction, which would leave new families unordered.
      .values({ familyId, steamAccountId, joinedAt: sql`clock_timestamp()` })
      .onConflictDoNothing();
  }
}
