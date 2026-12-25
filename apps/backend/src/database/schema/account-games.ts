import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { games } from './games.ts';
import { steamAccounts } from './steam-accounts.ts';

/**
 * - `owned`: in the account's library.
 * - `borrowed`: played without owning it, through family sharing.
 * - `removed`: owned earlier. Kept so that a game that comes back does not look new.
 */
export const accountGameStatus = pgEnum('account_game_status', ['owned', 'borrowed', 'removed']);

/** What each account has now, as of its last successful collection. */
export const accountGames = pgTable(
  'account_games',
  {
    steamAccountId: uuid('steam_account_id')
      .notNull()
      .references(() => steamAccounts.id, { onDelete: 'cascade' }),
    appid: integer()
      .notNull()
      .references(() => games.appid),
    status: accountGameStatus().notNull(),
    /** When the game became owned. Empty if it already was at the account's first collection. */
    addedAt: timestamp('added_at', { withTimezone: true }),
    playtimeForever: integer('playtime_forever').notNull(),
    playtime2weeks: integer('playtime_2weeks'),
  },
  (table) => [
    primaryKey({ columns: [table.steamAccountId, table.appid] }),
    index().on(table.appid),
    check('account_games_playtime_forever_positive', sql`${table.playtimeForever} >= 0`),
    check('account_games_playtime_2weeks_positive', sql`${table.playtime2weeks} >= 0`),
  ],
);

/** Total playtime at the end of each UTC day. Games without playtime have no row. */
export const playtimeHistory = pgTable(
  'playtime_history',
  {
    steamAccountId: uuid('steam_account_id')
      .notNull()
      .references(() => steamAccounts.id, { onDelete: 'cascade' }),
    date: date({ mode: 'string' }).notNull(),
    appid: integer()
      .notNull()
      .references(() => games.appid),
    playtimeForever: integer('playtime_forever').notNull(),
  },
  (table) => [primaryKey({ columns: [table.steamAccountId, table.date, table.appid] })],
);
