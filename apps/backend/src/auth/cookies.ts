import type { CookieOptions } from 'express';
import type { CoreConfig, HttpConfig } from '../shared/config.ts';

const BASE_OPTIONS: CookieOptions = { httpOnly: true, sameSite: 'lax', path: '/' };

export interface Cookie {
  name: string;
  options: CookieOptions;
}

/**
 * The frontend's server renders pages with this cookie, so it belongs to the frontend's host. That
 * host's subdomains, which include the API, receive it too, but not the sites next to it.
 */
export function sessionCookie(core: CoreConfig, http: HttpConfig): Cookie {
  const name = 'steam_family_session';
  if (!core.isProduction) return { name, options: BASE_OPTIONS };
  const domain = new URL(http.frontendOrigin).hostname;
  return { name: `__Secure-${name}`, options: { ...BASE_OPTIONS, secure: true, domain } };
}

/** Only the API reads this one. `__Host-` makes browsers refuse it from any other host. */
export function loginStateCookie(core: CoreConfig): Cookie {
  const name = 'steam_family_login_state';
  if (!core.isProduction) return { name, options: BASE_OPTIONS };
  return { name: `__Host-${name}`, options: { ...BASE_OPTIONS, secure: true } };
}
