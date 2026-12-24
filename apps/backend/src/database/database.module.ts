import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import type pg from 'pg';
import { CoreConfig } from '../shared/config.ts';
import { describeError } from '../shared/errors.ts';
import { AccountLock } from './account-lock.ts';
import {
  createDatabase,
  createPool,
  DATABASE,
  DATABASE_POOL,
  LOCK_POOL,
} from './database.provider.ts';

const logger = new Logger('Database');

function loggedPool(config: CoreConfig, max: number): pg.Pool {
  const pool = createPool(config.databaseUrl, max);
  // Without a listener, a dropped idle connection would crash the process.
  pool.on('error', (error) => logger.error(describeError(error)));
  return pool;
}

@Global()
@Module({
  providers: [
    { provide: CoreConfig, useFactory: () => CoreConfig.fromEnv(process.env) },
    {
      provide: DATABASE_POOL,
      useFactory: (config: CoreConfig) => loggedPool(config, 10),
      inject: [CoreConfig],
    },
    {
      provide: LOCK_POOL,
      useFactory: (config: CoreConfig) => loggedPool(config, 5),
      inject: [CoreConfig],
    },
    { provide: DATABASE, useFactory: createDatabase, inject: [DATABASE_POOL] },
    AccountLock,
  ],
  exports: [CoreConfig, DATABASE, DATABASE_POOL, AccountLock],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(
    @Inject(DATABASE_POOL) private readonly pool: pg.Pool,
    @Inject(LOCK_POOL) private readonly lockPool: pg.Pool,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.pool.end(), this.lockPool.end()]);
  }
}
