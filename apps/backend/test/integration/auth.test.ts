import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { SteamOpenId } from '../../src/auth/steam-openid.ts';
import { ALICE, API_ORIGIN, ORIGIN, TestApp } from '../support/test-app.ts';

let app: TestApp;
beforeAll(async () => {
  app = await TestApp.start();
});
afterAll(() => app.stop());
beforeEach(() => app.reset());

async function startLogin() {
  const response = await fetch(`${app.url}/auth/steam`, { redirect: 'manual' });
  const location = new URL(response.headers.get('location') ?? '');
  return {
    location,
    stateCookie: response.headers.getSetCookie()[0]?.split(';')[0] ?? '',
    returnTo: location.searchParams.get('openid.return_to') ?? '',
  };
}

function finishLogin(returnTo: string, cookie: string, extra = '') {
  const { search } = new URL(returnTo);
  return fetch(`${app.url}/auth/steam/callback${search}${extra}`, {
    redirect: 'manual',
    headers: { cookie },
  });
}

test('sends the browser to Steam with this application as the return address', async () => {
  const { location, returnTo } = await startLogin();
  expect(location.origin + location.pathname).toBe('https://steamcommunity.com/openid/login');
  expect(location.searchParams.get('openid.realm')).toBe(API_ORIGIN);
  expect(returnTo).toMatch(/^http:\/\/localhost:3001\/auth\/steam\/callback\?state=.{22}$/);
});

test('a confirmed login opens a session that logout revokes', async () => {
  const verify = vi.spyOn(app.nest.get(SteamOpenId), 'verify').mockResolvedValue(ALICE);
  const { stateCookie, returnTo } = await startLogin();

  const response = await finishLogin(returnTo, stateCookie);

  expect(verify).toHaveBeenCalledWith(expect.any(URLSearchParams), returnTo);
  expect(response.headers.get('location')).toBe(`${ORIGIN}/`);
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('steam_family_session='));
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Lax/);
  expect(cookie).toMatch(/Expires=/);

  const headers = { cookie: cookie?.split(';')[0] ?? '', origin: ORIGIN };
  const me = await fetch(`${app.url}/auth/me`, { headers });
  expect(await me.json()).toMatchObject({ steamId64: ALICE });

  const token = headers.cookie.split('=')[1];
  expect(await app.query('SELECT 1 FROM sessions WHERE id = $1', [token])).toHaveLength(0);

  const logout = await fetch(`${app.url}/auth/logout`, { method: 'POST', headers });
  expect(logout.status).toBe(204);
  expect((await fetch(`${app.url}/auth/me`, { headers })).status).toBe(401);
  verify.mockRestore();
});

test('rejects a callback that this browser did not start', async () => {
  const verify = vi.spyOn(app.nest.get(SteamOpenId), 'verify').mockResolvedValue(ALICE);
  const { returnTo } = await startLogin();
  for (const cookie of ['', 'steam_family_login_state=another-state-value-xx']) {
    const response = await finishLogin(returnTo, cookie);
    expect(response.headers.get('location')).toBe(`${ORIGIN}/?error=login_failed`);
  }
  expect(verify).not.toHaveBeenCalled();
  expect(await app.query('SELECT 1 FROM users')).toHaveLength(0);
  verify.mockRestore();
});

test('a forged Steam response does not open a session', async () => {
  const { stateCookie, returnTo } = await startLogin();
  const forged = `&openid.mode=id_res&openid.claimed_id=https://steamcommunity.com/openid/id/${ALICE}`;
  const response = await finishLogin(returnTo, stateCookie, forged);
  expect(response.headers.get('location')).toBe(`${ORIGIN}/?error=login_failed`);
  expect(await app.query('SELECT 1 FROM sessions')).toHaveLength(0);
});

test('reports a cancelled login', async () => {
  const { stateCookie, returnTo } = await startLogin();
  const response = await finishLogin(returnTo, stateCookie, '&openid.mode=cancel');
  expect(response.headers.get('location')).toBe(`${ORIGIN}/?error=login_cancelled`);
});

test('an expired session is refused', async () => {
  const client = await app.signIn(ALICE);
  expect((await client.get('/auth/me')).status).toBe(200);
  await app.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
  expect((await client.get('/auth/me')).status).toBe(401);
});

test('only the frontend may call the API from a browser with credentials', async () => {
  const preflight = await fetch(`${app.url}/families`, {
    method: 'OPTIONS',
    headers: { origin: ORIGIN, 'access-control-request-method': 'PATCH' },
  });
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get('access-control-allow-credentials')).toBe('true');
  expect(preflight.headers.get('access-control-allow-methods')).toContain('PATCH');

  // The allowed origin never follows the caller, so browsers hide the answer from other sites.
  const foreign = await fetch(`${app.url}/health`, { headers: { origin: 'https://evil.example' } });
  expect(foreign.headers.get('access-control-allow-origin')).toBe(ORIGIN);
});
