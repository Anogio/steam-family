import { createHmac, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lte } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.provider.ts';
import { sessions, users } from '../database/schema/index.ts';
import { HttpConfig } from '../shared/config.ts';

export const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export interface AuthenticatedUser {
  userId: string;
  steamAccountId: string;
}

@Injectable()
export class SessionsRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly config: HttpConfig,
  ) {}

  /** Returns the token for the browser. Only its keyed hash is stored. */
  async create(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
    await this.db.delete(sessions).where(lte(sessions.expiresAt, new Date()));
    await this.db.insert(sessions).values({ id: this.hash(token), userId, expiresAt });
    return { token, expiresAt };
  }

  async findUser(token: string): Promise<AuthenticatedUser | undefined> {
    const [user] = await this.db
      .select({ userId: users.id, steamAccountId: users.steamAccountId })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, this.hash(token)), gt(sessions.expiresAt, new Date())));
    return user;
  }

  async revoke(token: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.id, this.hash(token)));
  }

  private hash(token: string): string {
    return createHmac('sha256', this.config.sessionSecret).update(token).digest('base64url');
  }
}
