import type { ExtractTablesWithRelations } from 'drizzle-orm';
import { drizzle, type NodePgDatabase, type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { PgTransaction } from 'drizzle-orm/pg-core';
import pg from 'pg';
import * as schema from './schema/index.ts';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = PgTransaction<
  NodePgQueryResultHKT,
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;
/** Lets repository helpers run either standalone or inside a caller's transaction. */
export type Executor = Database | Transaction;

export const DATABASE = Symbol('DATABASE');
export const DATABASE_POOL = Symbol('DATABASE_POOL');
export const LOCK_POOL = Symbol('LOCK_POOL');

export function createPool(connectionString: string, max: number): pg.Pool {
  return new pg.Pool({ connectionString, max, connectionTimeoutMillis: 10_000 });
}

export function createDatabase(pool: pg.Pool): Database {
  return drizzle(pool, { schema });
}

export function isUniqueViolation(error: unknown, constraint: string): boolean {
  return matchesPgError(error, '23505', constraint);
}

export function isForeignKeyViolation(error: unknown): boolean {
  return matchesPgError(error, '23503');
}

function matchesPgError(error: unknown, code: string, constraint?: string): boolean {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  return (
    cause instanceof pg.DatabaseError &&
    cause.code === code &&
    (constraint === undefined || cause.constraint === constraint)
  );
}
