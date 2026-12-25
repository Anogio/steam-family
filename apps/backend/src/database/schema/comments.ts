import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { families } from './families.ts';
import { games } from './games.ts';
import { steamAccounts } from './steam-accounts.ts';

/** What a member thinks of a game, shared with one family. They stay when the author leaves. */
export const gameComments = pgTable(
  'game_comments',
  {
    id: uuid().primaryKey().defaultRandom(),
    familyId: uuid('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    appid: integer()
      .notNull()
      .references(() => games.appid),
    authorSteamAccountId: uuid('author_steam_account_id')
      .notNull()
      .references(() => steamAccounts.id),
    text: text().notNull(),
    /** Out of ten. */
    grade: integer().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.familyId, table.appid, table.authorSteamAccountId),
    index().on(table.familyId, table.createdAt),
    check('game_comments_grade_range', sql`${table.grade} BETWEEN 1 AND 10`),
  ],
);
