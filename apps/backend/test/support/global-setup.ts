import { randomUUID } from 'node:crypto';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../../src/database/migrate.ts';
import { asAdmin, databaseUrl } from './databases.ts';

declare module 'vitest' {
  interface ProvidedContext {
    templateDatabase: string;
  }
}

/** Migrates one template. Copying it gives each test file a private database almost for free. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const template = `test_template_${randomUUID().slice(0, 8)}`;
  await asAdmin(`CREATE DATABASE ${template}`);
  await runMigrations(databaseUrl(template));
  project.provide('templateDatabase', template);
  return () => asAdmin(`DROP DATABASE IF EXISTS ${template} WITH (FORCE)`);
}
