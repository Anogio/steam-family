import { Inject, Injectable } from '@nestjs/common';
import type { FamilyGame } from '@steam-family/api-types';
import { sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.provider.ts';
import {
  familyAnnotations,
  gameAnnotations,
} from '../library/infrastructure/family-annotations.ts';
import { familyGames } from '../library/infrastructure/family-games.ts';

export type WishedGame = Pick<FamilyGame, 'appid' | 'tagIds' | 'comments'>;

@Injectable()
export class WishlistRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Those that are not in the library, with what the family says about them. */
  async listMissing(familyId: string, appids: number[]): Promise<WishedGame[]> {
    const { rows } = await this.db.execute<WishedGame & Record<string, unknown>>(sql`
      WITH ${familyAnnotations(familyId)}
      SELECT wished.appid, ${gameAnnotations(sql`wished.appid`)}
      FROM json_array_elements_text(${JSON.stringify(appids)}::json) AS element
      CROSS JOIN LATERAL (SELECT element::int AS appid) AS wished
      WHERE wished.appid NOT IN (SELECT ag.appid ${familyGames(familyId)})
    `);
    return rows;
  }
}
