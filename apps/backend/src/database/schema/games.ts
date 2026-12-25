import { boolean, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const games = pgTable('games', {
  appid: integer().primaryKey(),
  name: text(),
  iconUrl: text('icon_url'),
  coverUrl: text('cover_url'),
  /** `false` for demos and tools, which the library leaves out. */
  isGame: boolean('is_game').notNull().default(true),
  /** When the store was last asked about the cover and the kind of app. */
  storeCheckedAt: timestamp('store_checked_at', { withTimezone: true }),
  metadataUpdatedAt: timestamp('metadata_updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
