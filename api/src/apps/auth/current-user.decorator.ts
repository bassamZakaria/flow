import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { JwtPayload } from './jwt.util';

export interface AuthenticatedUser extends JwtPayload {
  /** Role of the user on the workspace identified by the route, set by WorkspaceScopeGuard. */
  workspaceRole?: string;
  /** Numeric workspace id resolved by WorkspaceScopeGuard, if any. */
  workspaceId?: number;
}

/**
 * Extracts `req.user` (JWT payload) enriched with workspace info if WorkspaceScopeGuard
 * populated it. Returns `undefined` when auth is disabled / route is @Public so services
 * can opt to fall back to the legacy flow.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
    const req = ctx.switchToHttp().getRequest<Request & { user?: JwtPayload; workspaceRole?: string; workspaceId?: number }>();
    if (!req.user) return undefined;
    return {
      ...req.user,
      workspaceRole: req.workspaceRole,
      workspaceId: req.workspaceId,
    };
  },
);
