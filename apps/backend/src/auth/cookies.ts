import type { CookieOptions } from 'express';

/** The `__Host-` prefix makes browsers reject the cookie if a sibling domain tries to set it. */
export function cookieName(name: string, isProduction: boolean): string {
  return isProduction ? `__Host-${name}` : name;
}

export function cookieOptions(isProduction: boolean): CookieOptions {
  return { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/' };
}

export const SESSION_COOKIE = 'steam_family_session';
export const LOGIN_STATE_COOKIE = 'steam_family_login_state';
