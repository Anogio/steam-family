import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { RunDailyCollection } from '../library/application/run-daily-collection.ts';
import { exitCodeFor, formatReport } from '../library/domain/collection-report.ts';
import { describeError } from '../shared/errors.ts';
import { createLogger } from '../shared/logger.ts';
import { WorkerModule } from './worker.module.ts';

async function run(): Promise<number> {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: createLogger(),
    abortOnError: false,
  });
  try {
    const report = await app.get(RunDailyCollection).execute();
    const exitCode = exitCodeFor(report);
    new Logger('Worker').log({ event: 'daily_collection_completed', ...report, exitCode });
    console.log(formatReport(report));
    return exitCode;
  } finally {
    await app.close();
  }
}

try {
  process.exitCode = await run();
} catch (error) {
  new Logger('Worker').error({ event: 'daily_collection_failed', reason: describeError(error) });
  process.exitCode = 1;
}
