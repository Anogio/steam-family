import { type SQL, sql } from 'drizzle-orm';

/** For timestamps inside JSON, which the driver does not convert. */
export function isoTimestamp(column: SQL): SQL {
  return sql`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
}
