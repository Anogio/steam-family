import { expect, test } from 'vitest';
import { CoreConfig, HttpConfig } from '../shared/config.ts';
import { loginStateCookie, sessionCookie } from './cookies.ts';

const env = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://localhost/test',
  STEAM_API_KEY: 'key',
  SESSION_SECRET: 'a-session-secret-of-at-least-32-characters',
  FRONTEND_URL: 'https://app.example.com',
  STEAM_OPENID_REALM: 'https://api.app.example.com',
  STEAM_OPENID_RETURN_URL: 'https://api.app.example.com/auth/steam/callback',
};

test('in production, the frontend and the API share the session but not the login state', () => {
  const core = CoreConfig.fromEnv(env);
  expect(sessionCookie(core, HttpConfig.fromEnv(env))).toEqual({
    name: '__Secure-steam_family_session',
    options: {
      domain: 'app.example.com',
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secure: true,
    },
  });
  expect(loginStateCookie(core).name).toMatch(/^__Host-/);
  expect(loginStateCookie(core).options).not.toHaveProperty('domain');
});

test.each(['https://api.example.com/callback', 'https://notapp.example.com/callback'])(
  'refuses to start with an API that cannot set the session cookie: %s',
  (url) => {
    expect(() => HttpConfig.fromEnv({ ...env, STEAM_OPENID_RETURN_URL: url })).toThrow(
      /STEAM_OPENID_RETURN_URL: must be on the host of FRONTEND_URL/,
    );
  },
);
