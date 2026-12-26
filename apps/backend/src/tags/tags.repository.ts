import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Tag } from '@steam-family/api-types';
import { and, eq, sql } from 'drizzle-orm';
import {
  DATABASE,
  type Database,
  isForeignKeyViolation,
  isUniqueViolation,
} from '../database/database.provider.ts';
import { FAMILY_TAG_NAME_UNIQUE, familyTagGames, familyTags } from '../database/schema/index.ts';
import { familyGames } from '../library/infrastructure/family-games.ts';
import { AppError } from '../shared/errors.ts';

@Injectable()
export class TagsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(familyId: string): Promise<Tag[]> {
    return this.db
      .select({
        id: familyTags.id,
        name: familyTags.name,
        // A tagged game can leave the library, for example with the member who owns it.
        gameCount: sql<number>`(count(*) FILTER (
          WHERE ${familyTagGames.appid} IN (SELECT ag.appid ${familyGames(familyId)})
        ))::int`,
      })
      .from(familyTags)
      .leftJoin(familyTagGames, eq(familyTagGames.familyTagId, familyTags.id))
      .where(eq(familyTags.familyId, familyId))
      .groupBy(familyTags.id)
      .orderBy(sql`lower(${familyTags.name})`);
  }

  async create(familyId: string, name: string, createdByUserId: string): Promise<Tag> {
    const [tag] = await rejectDuplicateName(() =>
      this.db
        .insert(familyTags)
        .values({ familyId, name, createdByUserId })
        .returning({ id: familyTags.id, name: familyTags.name }),
    );
    if (!tag) throw new Error('Tag was not created');
    return { ...tag, gameCount: 0 };
  }

  async rename(familyId: string, tagId: string, name: string): Promise<boolean> {
    const updated = await rejectDuplicateName(() =>
      this.db
        .update(familyTags)
        .set({ name })
        .where(inFamily(familyId, tagId))
        .returning({ id: familyTags.id }),
    );
    return updated.length > 0;
  }

  async delete(familyId: string, tagId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(familyTags)
      .where(inFamily(familyId, tagId))
      .returning({ id: familyTags.id });
    return deleted.length > 0;
  }

  async belongsToFamily(familyId: string, tagId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: familyTags.id })
      .from(familyTags)
      .where(inFamily(familyId, tagId));
    return rows.length > 0;
  }

  /** Returns `false` if the tag was deleted in the meantime. */
  async assign(tagId: string, appid: number): Promise<boolean> {
    try {
      await this.db
        .insert(familyTagGames)
        .values({ familyTagId: tagId, appid })
        .onConflictDoNothing();
      return true;
    } catch (error) {
      if (isForeignKeyViolation(error)) return false;
      throw error;
    }
  }

  async unassign(tagId: string, appid: number): Promise<void> {
    await this.db
      .delete(familyTagGames)
      .where(and(eq(familyTagGames.familyTagId, tagId), eq(familyTagGames.appid, appid)));
  }
}

function inFamily(familyId: string, tagId: string) {
  return and(eq(familyTags.familyId, familyId), eq(familyTags.id, tagId));
}

async function rejectDuplicateName<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, FAMILY_TAG_NAME_UNIQUE)) {
      throw new AppError(
        HttpStatus.CONFLICT,
        'TAG_NAME_TAKEN',
        'A tag with this name already exists',
      );
    }
    throw error;
  }
}
