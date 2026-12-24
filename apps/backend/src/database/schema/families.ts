import { index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { steamAccounts } from './steam-accounts.ts';
import { users } from './users.ts';

export const families = pgTable('families', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const familyMemberships = pgTable(
  'family_memberships',
  {
    id: uuid().primaryKey().defaultRandom(),
    familyId: uuid('family_id')
      .notNull()
      .references(() => families.id, { onDelete: 'cascade' }),
    steamAccountId: uuid('steam_account_id')
      .notNull()
      .references(() => steamAccounts.id),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('family_memberships_family_account_unique').on(table.familyId, table.steamAccountId),
    index().on(table.steamAccountId),
  ],
);
