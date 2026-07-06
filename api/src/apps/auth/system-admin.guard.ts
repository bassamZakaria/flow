import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Request } from 'express';
import { JwtPayload } from './jwt.util';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

export const SYSTEM_ADMIN_KEY = 'systemAdminRequired';

/**
 * Marks a handler as requiring system-admin privileges.
 *
 * "System admin" here means: the calling user is an Owner or Admin of at least
 * one workspace. Used for global, non-workspace-scoped mutations such as
 * `/users` CRUD that the WorkspaceScopeGuard cannot anchor to a workspace.
 */
export const SystemAdmin = () => SetMetadata(SYSTEM_ADMIN_KEY, true);

@Injectable()
export class SystemAdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<boolean>(SYSTEM_ADMIN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const req = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    if (!req.user?.sub) ExceptionUtility.unauthorized('Authentication required');

    // Gate on the real platform-admin flag, NOT on holding Owner/Admin in some
    // workspace (which any user can self-provision by creating a workspace).
    const rows = (await this.dataSource.query(
      `SELECT is_system_admin FROM "user" WHERE uuid = $1 LIMIT 1`,
      [req.user.sub],
    )) as Array<{ is_system_admin: boolean }>;
    if (!rows[0]?.is_system_admin) ExceptionUtility.forbidden('System admin role required');

    return true;
  }
}
