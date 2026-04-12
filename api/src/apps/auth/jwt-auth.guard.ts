import { CanActivate, ExecutionContext, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { JwtPayload } from './jwt.util';

export const PUBLIC_ROUTE_KEY = 'isPublicRoute';
/** Opt-out marker for routes that should NOT require auth when JwtAuthGuard is enabled globally. */
export const Public = () => SetMetadata(PUBLIC_ROUTE_KEY, true);

/**
 * Optional JWT guard. Apply per-route with `@UseGuards(JwtAuthGuard)` or
 * wire globally via APP_GUARD (not done by default — auth is opt-in for MVP).
 * Reads `Authorization: Bearer <token>` and attaches the decoded payload to req.user.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Authorization: Bearer token');
    }
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      req.user = this.authService.verify(token);
      return true;
    } catch (err) {
      throw new UnauthorizedException((err as Error).message);
    }
  }
}
