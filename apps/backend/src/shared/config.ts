import { z } from 'zod';

const coreSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url(),
  STEAM_API_KEY: z.string().min(1),
});

const httpSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(3001),
    FRONTEND_URL: z.url(),
    STEAM_OPENID_RETURN_URL: z.url(),
    STEAM_OPENID_REALM: z.url(),
    SESSION_SECRET: z.string().min(32),
    /** Without it, everything works but the advisor. */
    OPENAI_API_KEY: z.string().optional(),
  })
  .refine((env) => isSameOrSubdomain(env.STEAM_OPENID_RETURN_URL, env.FRONTEND_URL), {
    // Browsers would otherwise drop the session cookie, and every login would silently fail.
    path: ['STEAM_OPENID_RETURN_URL'],
    params: { reason: 'must be on the host of FRONTEND_URL or on one of its subdomains' },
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
    readonly openAiApiKey: string | undefined,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv): HttpConfig {
    const parsed = parseEnv(httpSchema, env);
    return new HttpConfig(
      parsed.PORT,
      new URL(parsed.FRONTEND_URL).origin,
      parsed.STEAM_OPENID_RETURN_URL,
      parsed.STEAM_OPENID_REALM,
      parsed.SESSION_SECRET,
      parsed.OPENAI_API_KEY || undefined,
    );
  }
}

function isSameOrSubdomain(url: string, parentUrl: string): boolean {
  const { hostname } = new URL(url);
  const parent = new URL(parentUrl).hostname;
  return hostname === parent || hostname.endsWith(`.${parent}`);
}

function parseEnv<T extends z.ZodType>(schema: T, env: NodeJS.ProcessEnv): z.infer<T> {
  const result = schema.safeParse(env);
  if (!result.success) {
    // Report names and reasons only: values may be secrets.
    const problems = result.error.issues.map((issue) => {
      const reason = issue.code === 'custom' ? issue.params?.reason : issue.code;
      return `${issue.path.join('.')}: ${reason}`;
    });
    throw new Error(`Invalid environment configuration: ${problems.join(', ')}`);
  }
  return result.data;
}
