import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { steamAccounts } from './steam-accounts.ts';

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  steamAccountId: uuid('steam_account_id')
    .notNull()
    .unique()
    .references(() => steamAccounts.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  'sessions',
  {
    // Keyed hash of the browser's token, so a database leak does not expose usable sessions.
    id: text().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.userId), index().on(table.expiresAt)],
);
