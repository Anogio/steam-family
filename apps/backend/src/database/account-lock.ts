import { Inject, Injectable } from '@nestjs/common';
import type pg from 'pg';
import { LOCK_POOL } from './database.provider.ts';

const COLLECTION_LOCK_NAMESPACE = 7_301;

@Injectable()
export class AccountLock {
  /**
   * Locks are held for a whole collection, including the Steam call. They use their own pool so
   * that lock holders can never exhaust the connections they need to finish their work.
   */
  constructor(@Inject(LOCK_POOL) private readonly pool: pg.Pool) {}

  /** Runs `work` while holding the account's lock, or returns `null` if it is already held. */
  async tryRun<T>(steamAccountId: string, work: () => Promise<T>): Promise<T | null> {
    const client = await this.pool.connect();
    let connectionError: Error | undefined;
    const key = [COLLECTION_LOCK_NAMESPACE, steamAccountId];
    try {
      const { rows } = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_lock($1::int, hashtext($2)) AS locked',
        key,
      );
      if (!rows[0]?.locked) return null;
      try {
        return await work();
      } finally {
        await client
          .query('SELECT pg_advisory_unlock($1::int, hashtext($2))', key)
          .catch((error: Error) => {
            connectionError = error;
          });
      }
    } finally {
      // Destroying a broken connection makes PostgreSQL release the lock.
      client.release(connectionError);
    }
  }
}
