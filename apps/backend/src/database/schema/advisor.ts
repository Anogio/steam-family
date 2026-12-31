import { date, index, integer, pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core';
import { users } from './users.ts';

/** How many questions a user asked on a day, in UTC. */
export const advisorUsage = pgTable(
  'advisor_usage',
  {
    day: date().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    questionCount: integer('question_count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.day, table.userId] }), index().on(table.userId)],
);
