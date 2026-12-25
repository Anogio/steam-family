import { sql } from 'drizzle-orm';
import { check, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const syncStatus = pgEnum('sync_status', ['success', 'unavailable', 'error']);

export const steamAccounts = pgTable(
  'steam_accounts',
  {
    id: uuid().primaryKey().defaultRandom(),
    steamId64: text('steam_id64').notNull().unique(),
    lastSyncAttemptAt: timestamp('last_sync_attempt_at', { withTimezone: true }),
    lastSyncStatus: syncStatus('last_sync_status'),
    /** When the library was last read. Empty until the first successful collection. */
    libraryCollectedAt: timestamp('library_collected_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('steam_accounts_steam_id64_format', sql`${table.steamId64} ~ '^[0-9]{17}$'`)],
);

export const steamProfileCache = pgTable('steam_profile_cache', {
  steamAccountId: uuid('steam_account_id')
    .primaryKey()
    .references(() => steamAccounts.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  profileUrl: text('profile_url'),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull(),
});
