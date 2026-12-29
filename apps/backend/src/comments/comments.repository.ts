import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.provider.ts';
import { gameComments } from '../database/schema/index.ts';

export interface CommentKey {
  familyId: string;
  appid: number;
  authorSteamAccountId: string;
}

export interface CommentContent {
  text: string;
  grade: number | null;
}

@Injectable()
export class CommentsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async save(key: CommentKey, content: CommentContent): Promise<void> {
    await this.db
      .insert(gameComments)
      .values({ ...key, ...content })
      .onConflictDoUpdate({
        target: [gameComments.familyId, gameComments.appid, gameComments.authorSteamAccountId],
        set: content,
      });
  }

  async delete({ familyId, appid, authorSteamAccountId }: CommentKey): Promise<void> {
    await this.db
      .delete(gameComments)
      .where(
        and(
          eq(gameComments.familyId, familyId),
          eq(gameComments.appid, appid),
          eq(gameComments.authorSteamAccountId, authorSteamAccountId),
        ),
      );
  }
}
