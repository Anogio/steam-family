import { Inject, Injectable } from '@nestjs/common';
import { and, eq, exists, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { DATABASE, type Database, type Executor } from '../../database/database.provider.ts';
import {
  familyMemberships,
  steamAccounts,
  steamProfileCache,
} from '../../database/schema/index.ts';
import type { SteamProfile } from '../application/steam-gateway.ts';

export type SteamAccount = typeof steamAccounts.$inferSelect;
export type SyncStatus = NonNullable<SteamAccount['lastSyncStatus']>;

@Injectable()
export class SteamAccountsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async findById(id: string): Promise<SteamAccount | undefined> {
    const [account] = await this.db.select().from(steamAccounts).where(eq(steamAccounts.id, id));
    return account;
  }

  async findOrCreate(steamId64: string, executor: Executor = this.db): Promise<SteamAccount> {
    await executor.insert(steamAccounts).values({ steamId64 }).onConflictDoNothing();
    const [account] = await executor
      .select()
      .from(steamAccounts)
      .where(eq(steamAccounts.steamId64, steamId64));
    if (!account) throw new Error('Steam account disappeared during creation');
    return account;
  }

  async recordSyncAttempt(id: string, attemptedAt: Date): Promise<void> {
    await this.db
      .update(steamAccounts)
      .set({ lastSyncAttemptAt: attemptedAt })
      .where(eq(steamAccounts.id, id));
  }

  async recordSyncStatus(
    id: string,
    status: SyncStatus,
    executor: Executor = this.db,
  ): Promise<void> {
    await executor
      .update(steamAccounts)
      .set({ lastSyncStatus: status })
      .where(eq(steamAccounts.id, id));
  }

  /** One row per account, however many families it belongs to. */
  async listIdsWithMembership(): Promise<string[]> {
    const rows = await this.db
      .select({ id: steamAccounts.id })
      .from(steamAccounts)
      .where(
        exists(
          this.db
            .select({ one: sql`1` })
            .from(familyMemberships)
            .where(eq(familyMemberships.steamAccountId, steamAccounts.id)),
        ),
      )
      .orderBy(steamAccounts.createdAt, steamAccounts.id);
    return rows.map((row) => row.id);
  }

  async listWithStaleProfile(ids: string[], staleBefore: Date): Promise<SteamAccount[]> {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select({ account: steamAccounts })
      .from(steamAccounts)
      .leftJoin(steamProfileCache, eq(steamProfileCache.steamAccountId, steamAccounts.id))
      .where(
        and(
          inArray(steamAccounts.id, ids),
          or(isNull(steamProfileCache.fetchedAt), lt(steamProfileCache.fetchedAt, staleBefore)),
        ),
      );
    return rows.map((row) => row.account);
  }

  async saveProfile(
    steamAccountId: string,
    profile: SteamProfile,
    executor: Executor = this.db,
  ): Promise<void> {
    const values = {
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      profileUrl: profile.profileUrl,
      fetchedAt: new Date(),
    };
    await executor
      .insert(steamProfileCache)
      .values({ steamAccountId, ...values })
      .onConflictDoUpdate({ target: steamProfileCache.steamAccountId, set: values });
  }
}
