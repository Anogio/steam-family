import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import type pg from 'pg';
import { CoreConfig } from '../shared/config.ts';
import { describeError } from '../shared/errors.ts';
import { createDatabase, createPool, DATABASE, DATABASE_POOL } from './database.provider.ts';

const logger = new Logger('Database');

function createLoggedPool(config: CoreConfig): pg.Pool {
  const pool = createPool(config.databaseUrl, 10);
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
      useFactory: createLoggedPool,
      inject: [CoreConfig],
    },
    { provide: DATABASE, useFactory: createDatabase, inject: [DATABASE_POOL] },
  ],
  exports: [CoreConfig, DATABASE, DATABASE_POOL],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE_POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
