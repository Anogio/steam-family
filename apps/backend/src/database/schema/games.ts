import { bigint, boolean, date, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const games = pgTable('games', {
  appid: integer().primaryKey(),
  name: text(),
  iconUrl: text('icon_url'),
  coverUrl: text('cover_url'),
  /** `false` for demos and tools, which the library leaves out. */
  isGame: boolean('is_game').notNull().default(true),
  /** The first release, on Steam or elsewhere. */
  releaseDate: date('release_date'),
  /** The package that the store sells. */
  storePackageId: integer('store_package_id'),
  /** Bytes on Windows, or `null` when unknown. */
  installedSize: bigint('installed_size', { mode: 'number' }),
  /** When the store was last asked about the game. */
  storeCheckedAt: timestamp('store_checked_at', { withTimezone: true }),
  metadataUpdatedAt: timestamp('metadata_updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
