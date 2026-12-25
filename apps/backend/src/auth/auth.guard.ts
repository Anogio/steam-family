import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { CoreConfig, HttpConfig } from '../shared/config.ts';
import { sessionCookie } from './cookies.ts';
import { type AuthenticatedUser, SessionsRepository } from './sessions.repository.ts';

const IS_PUBLIC = 'isPublic';

/** Opts a route out of authentication, which is otherwise required everywhere. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly sessionCookieName: string;

  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsRepository,
    coreConfig: CoreConfig,
    httpConfig: HttpConfig,
  ) {
    this.sessionCookieName = sessionCookie(coreConfig, httpConfig).name;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token: unknown = request.cookies[this.sessionCookieName];
    const user = typeof token === 'string' ? await this.sessions.findUser(token) : undefined;
    if (!user) throw new UnauthorizedException('Sign in with Steam to continue');
    request.user = user;
    return true;
  }
}
