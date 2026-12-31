import { Inject, Injectable } from '@nestjs/common';
import { eq, lt, sql } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.provider.ts';
import { advisorUsage } from '../database/schema/index.ts';

const TODAY = sql`(now() AT TIME ZONE 'UTC')::date`;

@Injectable()
export class AdvisorUsageRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async countQuestionsToday(): Promise<number> {
    const [usage] = await this.db
      .select({ count: sql<number>`coalesce(sum(${advisorUsage.questionCount}), 0)::int` })
      .from(advisorUsage)
      .where(eq(advisorUsage.day, TODAY));
    return usage?.count ?? 0;
  }

  /** Returns `false`, without counting, once the user has reached the limit for today. */
  async countQuestion(userId: string, limit: number): Promise<boolean> {
    const counted = await this.db
      .insert(advisorUsage)
      .values({ day: TODAY, userId, questionCount: 1 })
      .onConflictDoUpdate({
        target: [advisorUsage.day, advisorUsage.userId],
        set: { questionCount: sql`${advisorUsage.questionCount} + 1` },
        setWhere: lt(advisorUsage.questionCount, limit),
      })
      .returning({ userId: advisorUsage.userId });
    return counted.length > 0;
  }
}
