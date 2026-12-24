import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const games = pgTable('games', {
  appid: integer().primaryKey(),
  name: text(),
  iconUrl: text('icon_url'),
  metadataUpdatedAt: timestamp('metadata_updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
