import { Inject, Injectable } from '@nestjs/common';
import type { GameNote, NotePage } from '@steam-family/api-types';
import { and, eq, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.provider.ts';
import { gameNotes } from '../database/schema/index.ts';
import { NOTE_JSON, NOTES_WITH_AUTHOR } from './note-json.ts';

const PAGE_SIZE = 20;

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

  /** Newest first. Editing a note does not move it. */
  async list(familyId: string, offset: number): Promise<NotePage> {
    const { rows } = await this.db.execute<{ note: GameNote }>(sql`
      SELECT ${NOTE_JSON}::jsonb || jsonb_build_object('game', json_build_object(
        'appid', g.appid,
        'name', coalesce(g.name, 'App ' || g.appid),
        'iconUrl', g.icon_url
      )) AS note
      FROM ${NOTES_WITH_AUTHOR}
      JOIN games g ON g.appid = n.appid
      WHERE n.family_id = ${familyId}
      ORDER BY n.created_at DESC, n.id
      LIMIT ${PAGE_SIZE} OFFSET ${offset}
    `);
    const noteCount = await this.db.$count(gameNotes, eq(gameNotes.familyId, familyId));
    return { notes: rows.map((row) => row.note), noteCount };
  }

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
