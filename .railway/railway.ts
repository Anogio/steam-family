import { defineRailway, github, postgres, preserve, project, service } from 'railway/iac';

// `checkSuites` makes Railway wait for GitHub Actions, and skip the commit if they fail.
const source = github('Anogio/steam-family', { branch: 'main', checkSuites: true });

// Watch patterns could skip a service whose changes came with an earlier commit that failed its checks.
// The empty list is explicit because Railway keeps the previous patterns when the key is absent.
const watchPatterns: string[] = [];

const backendImage = {
  builder: 'DOCKERFILE' as const,
  dockerfilePath: 'apps/backend/Dockerfile',
  watchPatterns,
};

// The API must stay a subdomain of the frontend, so that both receive the session cookie.
const webDomain = 'steam-family.anog.fr';
const apiDomain = `api.${webDomain}`;

export default defineRailway(() => {
  const db = postgres('Postgres');

  const backend = service('backend', {
    source,
    build: backendImage,
    // Railway stops the deployment if this fails, so the API never runs on an outdated schema.
    preDeploy: 'node dist/database/migrate.js',
    start: 'node dist/main.js',
    healthcheck: '/health',
    healthcheckTimeout: 60,
    domains: [{ domain: apiDomain, port: 3001 }],
    env: {
      NODE_ENV: 'production',
      PORT: '3001',
      DATABASE_URL: db.env.DATABASE_URL,
      STEAM_API_KEY: preserve(),
      OPENAI_API_KEY: preserve(),
      SESSION_SECRET: { generator: '${{secret(64)}}', isSealed: true },
      FRONTEND_URL: `https://${webDomain}`,
      STEAM_OPENID_REALM: `https://${apiDomain}`,
      STEAM_OPENID_RETURN_URL: `https://${apiDomain}/auth/steam/callback`,
    },
  });

  const worker = service('worker', {
    source,
    build: backendImage,
    start: 'node dist/worker/collect-libraries.js',
    // The next daily run is the retry, and a failed exit code must stay visible.
    deploy: { cronSchedule: '0 4 * * *', restartPolicyType: 'NEVER' },
    env: {
      NODE_ENV: 'production',
      DATABASE_URL: db.env.DATABASE_URL,
      STEAM_API_KEY: preserve(),
    },
  });

  const web = service('web', {
    source,
    build: {
      builder: 'DOCKERFILE',
      dockerfilePath: 'apps/web/Dockerfile',
      watchPatterns,
    },
    healthcheck: '/',
    healthcheckTimeout: 60,
    domains: [
      { domain: webDomain, port: 3000 },
      { domain: `www.${webDomain}`, port: 3000 },
    ],
    env: {
      NODE_ENV: 'production',
      PORT: '3000',
      NEXT_PUBLIC_API_URL: `https://${apiDomain}`,
      BACKEND_URL: 'http://${{backend.RAILWAY_PRIVATE_DOMAIN}}:3001',
    },
  });

  return project('steam-family', { resources: [db, backend, worker, web] });
});
