import { defineRailway, github, postgres, preserve, project, service } from 'railway/iac';

const source = github('Anogio/steam-family', { branch: 'main' });

const sharedPaths = ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.dockerignore'];

const backendImage = {
  builder: 'DOCKERFILE' as const,
  dockerfilePath: 'apps/backend/Dockerfile',
  watchPatterns: ['apps/backend/**', ...sharedPaths],
};

// Railway assigns the domain, so the browser-facing origin is a reference and not a literal.
const webOrigin = 'https://${{web.RAILWAY_PUBLIC_DOMAIN}}';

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
    env: {
      NODE_ENV: 'production',
      PORT: '3001',
      DATABASE_URL: db.env.DATABASE_URL,
      STEAM_API_KEY: preserve(),
      SESSION_SECRET: { generator: '${{secret(64)}}', isSealed: true },
      FRONTEND_URL: webOrigin,
      STEAM_OPENID_REALM: webOrigin,
      STEAM_OPENID_RETURN_URL: `${webOrigin}/api/auth/steam/callback`,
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
      watchPatterns: ['apps/web/**', ...sharedPaths],
    },
    healthcheck: '/',
    healthcheckTimeout: 60,
    env: {
      NODE_ENV: 'production',
      PORT: '3000',
      BACKEND_URL: 'http://${{backend.RAILWAY_PRIVATE_DOMAIN}}:3001',
    },
  });

  return project('steam-family', { resources: [db, backend, worker, web] });
});
