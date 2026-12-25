import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { CurrentUser as SignedInUser } from '@steam-family/api-types';
import type { Request, Response } from 'express';
import { CoreConfig, HttpConfig } from '../shared/config.ts';
import { describeError } from '../shared/errors.ts';
import { UsersRepository } from '../users/users.repository.ts';
import { CurrentUser, Public } from './auth.guard.ts';
import { AuthService } from './auth.service.ts';
import { type Cookie, loginStateCookie, sessionCookie } from './cookies.ts';
import { type AuthenticatedUser, SessionsRepository } from './sessions.repository.ts';
import { OpenIdError, SteamOpenId } from './steam-openid.ts';

const LOGIN_STATE_LIFETIME_MS = 10 * 60 * 1000;

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);
  private readonly sessionCookie: Cookie;
  private readonly stateCookie: Cookie;

  constructor(
    private readonly openId: SteamOpenId,
    private readonly auth: AuthService,
    private readonly sessions: SessionsRepository,
    private readonly users: UsersRepository,
    private readonly config: HttpConfig,
    coreConfig: CoreConfig,
  ) {
    this.sessionCookie = sessionCookie(coreConfig, config);
    this.stateCookie = loginStateCookie(coreConfig);
  }

  @Public()
  @Get('steam')
  startLogin(@Res() response: Response): void {
    const state = randomBytes(16).toString('base64url');
    response.cookie(this.stateCookie.name, state, {
      ...this.stateCookie.options,
      maxAge: LOGIN_STATE_LIFETIME_MS,
    });
    response.redirect(this.openId.buildLoginUrl(this.returnTo(state), this.config.openIdRealm));
  }

  @Public()
  @Get('steam/callback')
  async finishLogin(@Req() request: Request, @Res() response: Response): Promise<void> {
    const state: unknown = request.cookies[this.stateCookie.name];
    response.clearCookie(this.stateCookie.name, this.stateCookie.options);
    const query = new URL(request.originalUrl, 'http://localhost').searchParams;

    if (query.get('openid.mode') === 'cancel') {
      response.redirect(this.frontendUrl('/?error=login_cancelled'));
      return;
    }
    try {
      // Binding the response to this browser prevents an attacker from logging a victim into the
      // attacker's own account.
      if (typeof state !== 'string' || !isSameSecret(state, query.get('state') ?? '')) {
        throw new OpenIdError('Login state does not match');
      }
      const steamId64 = await this.openId.verify(query, this.returnTo(state));
      const session = await this.auth.logIn(steamId64);
      response.cookie(this.sessionCookie.name, session.token, {
        ...this.sessionCookie.options,
        expires: session.expiresAt,
      });
      response.redirect(this.frontendUrl('/'));
    } catch (error) {
      this.logger.warn({ event: 'login_failed', reason: describeError(error) });
      response.redirect(this.frontendUrl('/?error=login_failed'));
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logOut(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token: unknown = request.cookies[this.sessionCookie.name];
    if (typeof token === 'string') await this.sessions.revoke(token);
    response.clearCookie(this.sessionCookie.name, this.sessionCookie.options);
  }

  @Get('me')
  async me(@CurrentUser() current: AuthenticatedUser): Promise<SignedInUser> {
    const user = await this.users.findWithProfile(current.userId);
    if (!user) throw new UnauthorizedException('Sign in with Steam to continue');
    return user;
  }

  private returnTo(state: string): string {
    const url = new URL(this.config.openIdReturnUrl);
    url.searchParams.set('state', state);
    return url.toString();
  }

  private frontendUrl(path: string): string {
    return new URL(path, this.config.frontendOrigin).toString();
  }
}

function isSameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
