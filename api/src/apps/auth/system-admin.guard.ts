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
 * "System admin" here means: the calling user has the global `is_system_admin`
 * flag, OR holds role OWNER/ADMIN in at least one workspace. Used for global,
 * non-workspace-scoped mutations such as `/users` CRUD that the
 * WorkspaceScopeGuard cannot anchor to a workspace.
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
    if (req.user.apiKeyWorkspaceId !== undefined) ExceptionUtility.forbidden('Agent API keys cannot use system admin routes');

    // Product decision: workspace Owners/Admins get system-admin parity, loosening
    // the earlier A5 hardening that gated exclusively on is_system_admin.
    const rows = (await this.dataSource.query(
      `SELECT u.is_system_admin AS "isSystemAdmin",
              EXISTS (
                SELECT 1 FROM "workspace_member" wm
                WHERE wm.user_id = u.id AND wm.role IN ('OWNER', 'ADMIN')
                  AND EXISTS (
                    SELECT 1 FROM "workspace" w
                    WHERE w.id = wm.workspace_id AND w.deleted_at IS NULL
                  )
              ) AS "isWorkspaceAdmin"
       FROM "user" u
       WHERE u.uuid = $1
       LIMIT 1`,
      [req.user.sub],
    )) as Array<{ isSystemAdmin: boolean; isWorkspaceAdmin: boolean }>;
    const allowed = rows[0]?.isSystemAdmin || rows[0]?.isWorkspaceAdmin;
    if (!allowed) ExceptionUtility.forbidden('System admin role required');

    return true;
  }
}
