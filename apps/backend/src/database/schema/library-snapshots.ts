import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { games } from './games.ts';
import { steamAccounts } from './steam-accounts.ts';

export const librarySnapshots = pgTable(
  'library_snapshots',
  {
    id: uuid().primaryKey().defaultRandom(),
    steamAccountId: uuid('steam_account_id')
      .notNull()
      .references(() => steamAccounts.id, { onDelete: 'cascade' }),
    snapshotDate: date('snapshot_date', { mode: 'string' }).notNull(),
    collectedAt: timestamp('collected_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('library_snapshots_account_date_unique').on(table.steamAccountId, table.snapshotDate),
  ],
);

export const librarySnapshotGames = pgTable(
  'library_snapshot_games',
  {
    snapshotId: uuid('snapshot_id')
      .notNull()
      .references(() => librarySnapshots.id, { onDelete: 'cascade' }),
    appid: integer()
      .notNull()
      .references(() => games.appid),
    playtimeForever: integer('playtime_forever').notNull(),
    playtime2weeks: integer('playtime_2weeks'),
    /** `false` for a game that the account played without owning it, such as a borrowed one. */
    isOwned: boolean('is_owned').notNull().default(true),
  },
  (table) => [
    primaryKey({ columns: [table.snapshotId, table.appid] }),
    check('library_snapshot_games_playtime_forever_positive', sql`${table.playtimeForever} >= 0`),
    check('library_snapshot_games_playtime_2weeks_positive', sql`${table.playtime2weeks} >= 0`),
  ],
);
