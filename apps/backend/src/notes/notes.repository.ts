import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.provider.ts';
import { gameNotes } from '../database/schema/index.ts';

export interface NoteKey {
  familyId: string;
  appid: number;
  authorSteamAccountId: string;
}

export interface NoteContent {
  text: string;
  thumbsUp: boolean;
}

@Injectable()
export class NotesRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async save(key: NoteKey, content: NoteContent): Promise<void> {
    await this.db
      .insert(gameNotes)
      .values({ ...key, ...content })
      .onConflictDoUpdate({
        target: [gameNotes.familyId, gameNotes.appid, gameNotes.authorSteamAccountId],
        set: content,
      });
  }

  async delete({ familyId, appid, authorSteamAccountId }: NoteKey): Promise<void> {
    await this.db
      .delete(gameNotes)
      .where(
        and(
          eq(gameNotes.familyId, familyId),
          eq(gameNotes.appid, appid),
          eq(gameNotes.authorSteamAccountId, authorSteamAccountId),
        ),
      );
  }
}
