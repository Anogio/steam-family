import pg from 'pg';

/** The server from compose.yaml. Tests only touch databases they create themselves. */
export const ADMIN_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://steam_family:steam_family@localhost:5442/steam_family';

export function databaseUrl(name: string): string {
  const url = new URL(ADMIN_DATABASE_URL);
  url.pathname = `/${name}`;
  return url.toString();
}

export async function asAdmin(...statements: string[]): Promise<void> {
  const client = new pg.Client({ connectionString: ADMIN_DATABASE_URL });
  await client.connect();
  try {
    for (const statement of statements) await client.query(statement);
  } finally {
    await client.end();
  }
}
