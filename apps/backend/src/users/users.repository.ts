import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.provider.ts';
import { steamAccounts, steamProfileCache, users } from '../database/schema/index.ts';
import type { SteamProfile } from '../steam/application/steam-gateway.ts';
import { SteamAccountsRepository } from '../steam/infrastructure/steam-accounts.repository.ts';

export interface UserWithProfile {
  id: string;
  steamAccountId: string;
  steamId64: string;
  displayName: string | null;
  avatarUrl: string | null;
  profileUrl: string | null;
}

@Injectable()
export class UsersRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly accounts: SteamAccountsRepository,
  ) {}

  /** Links to the existing Steam account when a family member already added it. */
  async findOrCreateForSteamId(
    steamId64: string,
    profile: SteamProfile | null,
  ): Promise<{ id: string }> {
    return this.db.transaction(async (tx) => {
      const account = await this.accounts.findOrCreate(steamId64, tx);
      if (profile) await this.accounts.saveProfile(account.id, profile, tx);
      await tx.insert(users).values({ steamAccountId: account.id }).onConflictDoNothing();
      const [user] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.steamAccountId, account.id));
      if (!user) throw new Error('User disappeared during creation');
      return user;
    });
  }

  async findWithProfile(userId: string): Promise<UserWithProfile | undefined> {
    const [user] = await this.db
      .select({
        id: users.id,
        steamAccountId: steamAccounts.id,
        steamId64: steamAccounts.steamId64,
        displayName: steamProfileCache.displayName,
        avatarUrl: steamProfileCache.avatarUrl,
        profileUrl: steamProfileCache.profileUrl,
      })
      .from(users)
      .innerJoin(steamAccounts, eq(steamAccounts.id, users.steamAccountId))
      .leftJoin(steamProfileCache, eq(steamProfileCache.steamAccountId, steamAccounts.id))
      .where(eq(users.id, userId));
    return user;
  }
}
