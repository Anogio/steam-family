import { z } from 'zod';

const coreSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url(),
  STEAM_API_KEY: z.string().min(1),
});

const httpSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  FRONTEND_URL: z.url(),
  STEAM_OPENID_RETURN_URL: z.url(),
  STEAM_OPENID_REALM: z.url(),
  SESSION_SECRET: z.string().min(32),
});

/** Needed by every process, including the worker. */
export class CoreConfig {
  constructor(
    readonly isProduction: boolean,
    readonly databaseUrl: string,
    readonly steamApiKey: string,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv): CoreConfig {
    const parsed = parseEnv(coreSchema, env);
    return new CoreConfig(
      parsed.NODE_ENV === 'production',
      parsed.DATABASE_URL,
      parsed.STEAM_API_KEY,
    );
  }
}

/** Needed only by the HTTP API, so the worker never receives session secrets. */
export class HttpConfig {
  constructor(
    readonly port: number,
    readonly frontendOrigin: string,
    readonly openIdReturnUrl: string,
    readonly openIdRealm: string,
    readonly sessionSecret: string,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv): HttpConfig {
    const parsed = parseEnv(httpSchema, env);
    return new HttpConfig(
      parsed.PORT,
      new URL(parsed.FRONTEND_URL).origin,
      parsed.STEAM_OPENID_RETURN_URL,
      parsed.STEAM_OPENID_REALM,
      parsed.SESSION_SECRET,
    );
  }
}

function parseEnv<T extends z.ZodType>(schema: T, env: NodeJS.ProcessEnv): z.infer<T> {
  const result = schema.safeParse(env);
  if (!result.success) {
    // Report names and reasons only: values may be secrets.
    const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.code}`);
    throw new Error(`Invalid environment configuration: ${problems.join(', ')}`);
  }
  return result.data;
}
