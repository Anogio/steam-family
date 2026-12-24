import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { families } from './families.ts';
import { games } from './games.ts';
import { users } from './users.ts';

export const FAMILY_TAG_NAME_UNIQUE = 'family_tags_family_name_unique';

export const familyTags = pgTable(
  'family_tags',
  {
    id: uuid().primaryKey().defaultRandom(),
    familyId: uuid('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex(FAMILY_TAG_NAME_UNIQUE).on(table.familyId, sql`lower(${table.name})`)],
);

export const familyTagGames = pgTable(
  'family_tag_games',
  {
    familyTagId: uuid('family_tag_id')
      .notNull()
      .references(() => familyTags.id, { onDelete: 'cascade' }),
    appid: integer()
      .notNull()
      .references(() => games.appid),
  },
  (table) => [primaryKey({ columns: [table.familyTagId, table.appid] }), index().on(table.appid)],
);
