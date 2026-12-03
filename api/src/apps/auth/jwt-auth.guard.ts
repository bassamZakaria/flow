import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { API_KEY_PREFIX, AuthService } from './auth.service';
import { JwtPayload } from './jwt.util';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

export const PUBLIC_ROUTE_KEY = 'isPublicRoute';
/** Opt-out marker for routes that should NOT require auth when JwtAuthGuard is enabled globally. */
export const Public = () => SetMetadata(PUBLIC_ROUTE_KEY, true);

/**
 * Global JWT guard. Wired via APP_GUARD in `app.module.ts` so every route
 * requires `Authorization: Bearer <token>` by default. Routes that should
 * stay unauthenticated must opt out with `@Public()`.
 *
 * Reads the bearer token, verifies it via AuthService, and attaches the
 * decoded payload to `req.user`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      ExceptionUtility.unauthorized('Missing Authorization: Bearer token');
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (token.startsWith(API_KEY_PREFIX)) {
      req.user = await this.authService.verifyApiKey(token);
      return true;
    }
    let payload: JwtPayload;
    try {
      payload = this.authService.verify(token);
    } catch (err) {
      ExceptionUtility.unauthorized((err as Error).message);
    }
    await this.authService.assertActiveUser(payload!.sub);
    req.user = payload!;
    return true;
  }
}
