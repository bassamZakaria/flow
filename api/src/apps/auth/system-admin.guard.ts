import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Request } from 'express';
import { JwtPayload } from './jwt.util';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { WorkspaceRole } from '@/common/enums/domain.enums';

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

    const rows = (await this.dataSource.query(
      `SELECT 1 FROM workspace_member m
         JOIN "user" u ON u.id = m.user_id
        WHERE u.uuid = $1 AND m.role IN ($2, $3) LIMIT 1`,
      [req.user.sub, WorkspaceRole.Owner, WorkspaceRole.Admin],
    )) as Array<unknown>;
    if (rows.length === 0) ExceptionUtility.forbidden('System admin role required');

    return true;
  }
}
