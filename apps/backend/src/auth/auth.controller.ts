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
import type { Request, Response } from 'express';
import { CoreConfig, HttpConfig } from '../shared/config.ts';
import { describeError } from '../shared/errors.ts';
import { UsersRepository, type UserWithProfile } from '../users/users.repository.ts';
import { CurrentUser, Public } from './auth.guard.ts';
import { AuthService } from './auth.service.ts';
import { cookieName, cookieOptions, LOGIN_STATE_COOKIE, SESSION_COOKIE } from './cookies.ts';
import { type AuthenticatedUser, SessionsRepository } from './sessions.repository.ts';
import { OpenIdError, SteamOpenId } from './steam-openid.ts';

const LOGIN_STATE_LIFETIME_MS = 10 * 60 * 1000;

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);
  private readonly sessionCookie: string;
  private readonly stateCookie: string;

  constructor(
    private readonly openId: SteamOpenId,
    private readonly auth: AuthService,
    private readonly sessions: SessionsRepository,
    private readonly users: UsersRepository,
    private readonly config: HttpConfig,
    private readonly coreConfig: CoreConfig,
  ) {
    this.sessionCookie = cookieName(SESSION_COOKIE, coreConfig.isProduction);
    this.stateCookie = cookieName(LOGIN_STATE_COOKIE, coreConfig.isProduction);
  }

  @Public()
  @Get('steam')
  startLogin(@Res() response: Response): void {
    const state = randomBytes(16).toString('base64url');
    response.cookie(this.stateCookie, state, {
      ...cookieOptions(this.coreConfig.isProduction),
      maxAge: LOGIN_STATE_LIFETIME_MS,
    });
    response.redirect(this.openId.buildLoginUrl(this.returnTo(state), this.config.openIdRealm));
  }

  @Public()
  @Get('steam/callback')
  async finishLogin(@Req() request: Request, @Res() response: Response): Promise<void> {
    const options = cookieOptions(this.coreConfig.isProduction);
    const state: unknown = request.cookies[this.stateCookie];
    response.clearCookie(this.stateCookie, options);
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
      response.cookie(this.sessionCookie, session.token, {
        ...options,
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
    const token: unknown = request.cookies[this.sessionCookie];
    if (typeof token === 'string') await this.sessions.revoke(token);
    response.clearCookie(this.sessionCookie, cookieOptions(this.coreConfig.isProduction));
  }

  @Get('me')
  async me(@CurrentUser() current: AuthenticatedUser): Promise<UserWithProfile> {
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
