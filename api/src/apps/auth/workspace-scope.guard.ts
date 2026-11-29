import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Request } from 'express';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionKey } from '@/common/enums/permission.enums';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import { JwtPayload } from './jwt.util';
import { REQUIRE_PERMISSION_KEY } from './require-permission.decorator';

/** Metadata key for @MinRole(...). */
export const MIN_ROLE_KEY = 'workspaceMinRole';
/** Skip the workspace-scope check (route has no workspace-scoped entity). */
export const SKIP_WORKSPACE_SCOPE_KEY = 'skipWorkspaceScope';

/**
 * Declare the minimum workspace-role required for a handler.
 *
 * Ordered from least to most privileged:
 * VIEWER < MEMBER < ADMIN < OWNER.
 *
 * Default when no decorator is present: `VIEWER` for GET methods (read),
 * `MEMBER` otherwise (write).
 */
export const MinRole = (role: WorkspaceRole) => SetMetadata(MIN_ROLE_KEY, role);

/** Mark a controller/handler as exempt from the workspace-scope check. */
export const SkipWorkspaceScope = () => SetMetadata(SKIP_WORKSPACE_SCOPE_KEY, true);

export const API_KEY_OUTSIDE_WORKSPACE_KEY = 'apiKeyOutsideWorkspace';
/** Lets agent API keys call this route even though it is not tied to the key's workspace. */
export const AllowApiKeyOutsideWorkspace = () => SetMetadata(API_KEY_OUTSIDE_WORKSPACE_KEY, true);

const ROLE_RANK: Record<WorkspaceRole, number> = {
  [WorkspaceRole.Viewer]: 1,
  [WorkspaceRole.Member]: 2,
  [WorkspaceRole.Admin]: 3,
  [WorkspaceRole.Owner]: 4,
};

type RouteKind =
  | 'workspace'
  | 'project'
  | 'task'
  | 'board'
  | 'column'
  | 'space'
  | 'folder'
  | 'squad'
  | 'comment'
  | 'attachment'
  | 'checklist'
  | 'checklist-item'
  | 'dependency'
  | 'relationship'
  | 'lifecycle-step'
  | 'list'
  | 'time-entry'
  | 'saved-view'
  | 'saved-report'
  | 'demo-session'
  | 'workflow'
  | 'workflow-version'
  | 'pull-request'
  | null;

/**
 * Resolves the target workspace from the route's path params by walking the entity
 * graph, then enforces that `req.user` has a `workspace_member` row with role ≥
 * the handler's minimum role. Routes marked `@Public()` reach this guard without
 * `req.user`; we let those through and rely on the controller to do the right
 * thing (e.g. `/health`).
 */
@Injectable()
export class WorkspaceScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly permissions: PermissionsService,
    private readonly allowlists: AllowlistsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_WORKSPACE_SCOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const keyWorkspaceId = req.user?.apiKeyWorkspaceId;
    const keyMayLeaveWorkspace = this.reflector.getAllAndOverride<boolean>(API_KEY_OUTSIDE_WORKSPACE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const denyKeyOutsideWorkspace = () => {
      if (keyWorkspaceId !== undefined && !keyMayLeaveWorkspace) {
        ExceptionUtility.forbidden('Agent API keys can only be used inside their own workspace');
      }
    };
    if (skip) {
      denyKeyOutsideWorkspace();
      return true;
    }

    // No user means the route is `@Public()`. There's no identity to enforce on.
    if (!req.user) return true;

    const workspaceId = await this.resolveWorkspaceId(req);
    if (workspaceId === null) {
      denyKeyOutsideWorkspace();
      return true;
    }
    if (keyWorkspaceId !== undefined && keyWorkspaceId !== workspaceId) {
      ExceptionUtility.forbidden('This API key belongs to another workspace');
    }

    const userId = await this.resolveUserId(req);
    if (userId === null) ExceptionUtility.forbidden('User account not found');

    const membership = await this.dataSource.query(
      'SELECT role FROM workspace_member WHERE workspace_id = $1 AND user_id = $2 LIMIT 1',
      [workspaceId, userId],
    );
    const row = Array.isArray(membership) ? (membership[0] as { role?: string } | undefined) : undefined;
    if (!row?.role) ExceptionUtility.forbidden('Not a member of this workspace');

    const handlerMinRole =
      this.reflector.getAllAndOverride<WorkspaceRole>(MIN_ROLE_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? this.defaultMinRole(req.method);

    if (ROLE_RANK[row.role as WorkspaceRole] < ROLE_RANK[handlerMinRole]) {
      ExceptionUtility.forbidden(
        `Requires ${handlerMinRole} role on this workspace (have ${row.role})`,
      );
    }

    const requiredPermission = this.reflector.getAllAndOverride<PermissionKey>(
      REQUIRE_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredPermission) {
      const allowed = await this.permissions.canByWorkspaceId(
        workspaceId,
        row.role as WorkspaceRole,
        requiredPermission,
      );
      if (!allowed) {
        ExceptionUtility.forbidden(
          `Permission '${requiredPermission}' is disabled for role ${row.role} on this workspace`,
        );
      }
    }

    // Stash the resolved workspace on the request. Guards run BEFORE
    // interceptors in Nest, so the AuditInterceptor's ALS store does not exist
    // yet here — writing to it would be a no-op. Instead the interceptor reads
    // these request fields when it creates the store, so audit rows carry the
    // workspace context.
    const reqCtx = req as unknown as {
      workspaceId?: number;
      workspaceRole?: string;
      workspaceUuid?: string | null;
    };
    reqCtx.workspaceId = workspaceId;
    reqCtx.workspaceRole = row.role;
    reqCtx.workspaceUuid = await this.resolveWorkspaceUuid(workspaceId);

    await this.checkAllowlist(req, row.role as WorkspaceRole);

    return true;
  }

  private async checkAllowlist(
    req: Request & { user?: JwtPayload },
    workspaceRole: WorkspaceRole,
  ): Promise<void> {
    if (workspaceRole === WorkspaceRole.Owner || workspaceRole === WorkspaceRole.Admin) return;
    const params = (req.params ?? {}) as Record<string, string | undefined>;
    const email = req.user?.email ?? (await this.resolveUserEmail(req));

    const attempts: Array<{ type: AllowlistResourceType; uuid?: string }> = [
      { type: AllowlistResourceType.Space, uuid: params.spaceUuid },
      { type: AllowlistResourceType.Project, uuid: params.projectUuid },
    ];

    const path = req.path ?? req.url ?? '';
    const segs = path.split('/').filter(Boolean);
    if (params.uuid && !attempts.some((a) => a.uuid)) {
      if (segs.includes('spaces'))
        attempts.push({ type: AllowlistResourceType.Space, uuid: params.uuid });
      else if (segs.includes('projects'))
        attempts.push({ type: AllowlistResourceType.Project, uuid: params.uuid });
    }

    // Resolve the containing space for project/task/board/etc., so a denied
    // space also denies access to anything underneath it.
    const ancestorSpaceUuid = await this.resolveContainingSpaceUuid(req, segs);
    if (ancestorSpaceUuid && !attempts.some((a) => a.type === AllowlistResourceType.Space && a.uuid === ancestorSpaceUuid)) {
      attempts.push({ type: AllowlistResourceType.Space, uuid: ancestorSpaceUuid });
    }

    for (const a of attempts) {
      if (!a.uuid) continue;
      const allowed = await this.allowlists.isAllowed(a.type, a.uuid, email);
      if (!allowed) ExceptionUtility.notFound('Resource');
    }
  }

  private async resolveContainingSpaceUuid(
    req: Request,
    segs: string[],
  ): Promise<string | null> {
    const params = (req.params ?? {}) as Record<string, string | undefined>;
    const body = (req.body ?? {}) as Record<string, string | undefined>;
    const projectUuid =
      params.projectUuid ||
      body.projectUuid ||
      (params.uuid && segs.includes('projects') ? params.uuid : undefined);
    if (projectUuid) {
      try {
        const rows = (await this.dataSource.query(
          'SELECT s.uuid FROM project p LEFT JOIN space s ON s.id = p.space_id WHERE p.uuid = $1 LIMIT 1',
          [projectUuid],
        )) as Array<{ uuid: string | null }>;
        return rows[0]?.uuid ?? null;
      } catch { return null; }
    }
    const taskUuid =
      params.taskUuid || (params.uuid && segs.includes('tasks') ? params.uuid : undefined);
    if (taskUuid) {
      try {
        const rows = (await this.dataSource.query(
          `SELECT s.uuid FROM task t
             JOIN project p ON p.id = t.project_id
             LEFT JOIN space s ON s.id = p.space_id
            WHERE t.uuid = $1 LIMIT 1`,
          [taskUuid],
        )) as Array<{ uuid: string | null }>;
        return rows[0]?.uuid ?? null;
      } catch { return null; }
    }
    return null;
  }

  private async resolveUserEmail(
    req: Request & { user?: JwtPayload },
  ): Promise<string | null> {
    const sub = req.user?.sub;
    if (!sub) return null;
    const rows = (await this.dataSource.query(
      'SELECT email FROM "user" WHERE uuid = $1 LIMIT 1',
      [sub],
    )) as Array<{ email: string }>;
    return rows[0]?.email ?? null;
  }

  private defaultMinRole(method: string): WorkspaceRole {
    return method === 'GET' ? WorkspaceRole.Viewer : WorkspaceRole.Member;
  }

  private async resolveWorkspaceUuid(workspaceId: number): Promise<string | null> {
    try {
      const rows = (await this.dataSource.query(
        'SELECT uuid FROM workspace WHERE id = $1 LIMIT 1',
        [workspaceId],
      )) as Array<{ uuid: string }>;
      return rows[0]?.uuid ?? null;
    } catch {
      return null;
    }
  }

  private async resolveUserId(req: Request & { user?: JwtPayload }): Promise<number | null> {
    const sub = req.user?.sub;
    if (!sub) return null;
    const rows = (await this.dataSource.query(
      'SELECT id FROM "user" WHERE uuid = $1 LIMIT 1',
      [sub],
    )) as Array<{ id: number }>;
    return rows[0]?.id ?? null;
  }

  /** Walk the entity graph from whichever path param is present to workspace_id. */
  private async resolveWorkspaceId(req: Request): Promise<number | null> {
    const params = (req.params ?? {}) as Record<string, string | undefined>;

    // Route params vary by controller; try each in priority order.
    const attempts: Array<{ kind: RouteKind; uuid?: string }> = [
      { kind: 'workspace', uuid: params.workspaceUuid },
      { kind: 'project', uuid: params.projectUuid },
      { kind: 'task', uuid: params.taskUuid },
      { kind: 'board', uuid: params.boardUuid },
      { kind: 'column', uuid: params.columnUuid },
      { kind: 'space', uuid: params.spaceUuid },
      { kind: 'folder', uuid: params.folderUuid },
      { kind: 'squad', uuid: params.squadUuid },
      { kind: 'list', uuid: params.listUuid },
    ];

    // Some routes (e.g. POST /tasks, POST /projects) carry workspace
    // affiliation in the request body rather than path params.
    const body = (req.body ?? {}) as Record<string, string | undefined>;
    attempts.push(
      { kind: 'workspace', uuid: body.workspaceUuid },
      { kind: 'project', uuid: body.projectUuid },
      { kind: 'space', uuid: body.spaceUuid },
      { kind: 'folder', uuid: body.folderUuid },
      { kind: 'list', uuid: body.listUuid },
      { kind: 'task', uuid: body.taskUuid },
      // Confused-deputy guard: a task's dependency / relationship / move target
      // must live in the same workspace as the primary task, or the "all inputs
      // must agree" check below rejects the request. Without this, a member of
      // workspace A could link to (and read back) tasks in workspace B.
      { kind: 'task', uuid: body.successorUuid },
      { kind: 'task', uuid: body.targetTaskUuid },
      { kind: 'task', uuid: body.beforeUuid },
      { kind: 'task', uuid: body.afterUuid },
      { kind: 'task', uuid: body.parentTaskUuid },
    );

    // The generic :uuid path param (e.g. POST /tasks/:uuid/relationships) MUST
    // participate in the "all must agree" check below — not merely serve as a
    // last-resort fallback. Otherwise a body target (successorUuid /
    // targetTaskUuid / parentTaskUuid / …) becomes the SOLE workspace authority,
    // and the guard authorizes against the attacker's workspace while the
    // operation touches the victim entity named in the URL.
    if (params.uuid) {
      const primaryKind = this.primaryUuidKind(req.path ?? req.url ?? '', params.uuid);
      if (primaryKind) attempts.push({ kind: primaryKind, uuid: params.uuid });
    }

    // Resolve every present input. They must all agree on the same workspace_id;
    // otherwise the route is being asked to authorize against workspace A while
    // operating on workspace B's data (confused-deputy).
    let resolved = await this.resolveAttempts(attempts);

    // Query params are consulted only as a fallback for routes with no path/body
    // workspace anchor (daily-plans, demo-sessions list). When the path or body
    // already anchored the workspace, query params like projectUuid are mere
    // filters and must not compete with the authoritative anchor.
    // Contract: routes whose operative workspace comes from query params must
    // ALSO assert membership in their service layer (the guard defers to
    // path/body anchors when present).
    if (resolved.length === 0) {
      const query = (req.query ?? {}) as Record<string, string | undefined>;
      resolved = await this.resolveAttempts([
        { kind: 'workspace', uuid: query.workspaceUuid },
        { kind: 'project', uuid: query.projectUuid },
      ]);
    }

    if (resolved.length > 0) {
      const first = resolved[0];
      if (resolved.some((id) => id !== first)) {
        ExceptionUtility.forbidden('Conflicting workspace identifiers in request');
      }
      return first;
    }

    // The generic :uuid (added to `attempts` above via primaryUuidKind) already
    // covers plain entity routes like GET /tasks/:uuid, so no separate
    // from-the-end fallback is needed — and that fallback mis-resolved
    // sub-resource routes (see primaryUuidKind).

    // Could not tie the route to any workspace. Treat as unscoped — guard allows.
    return null;
  }

  private async resolveAttempts(
    attempts: Array<{ kind: RouteKind; uuid?: string }>,
  ): Promise<number[]> {
    const resolved: number[] = [];
    for (const a of attempts) {
      if (a.uuid) {
        const id = await this.lookup(a.kind!, a.uuid);
        if (id !== null) resolved.push(id);
      }
    }
    return resolved;
  }

  /** Map a URL path segment (a collection name) to the entity kind it holds. */
  private segmentToKind(seg: string): RouteKind {
    switch (seg) {
      case 'workspaces': return 'workspace';
      case 'projects': return 'project';
      case 'tasks': return 'task';
      case 'boards': return 'board';
      case 'columns': return 'column';
      case 'spaces': return 'space';
      case 'folders': return 'folder';
      case 'squads': return 'squad';
      case 'comments': return 'comment';
      case 'attachments': return 'attachment';
      case 'checklists': return 'checklist';
      case 'checklist-items': return 'checklist-item';
      case 'dependencies': return 'dependency';
      case 'relationships': return 'relationship';
      case 'lifecycle-steps': return 'lifecycle-step';
      case 'lists': return 'list';
      case 'time-entries': return 'time-entry';
      case 'saved-views': return 'saved-view';
      case 'views': return 'saved-view'; // saved-views controller mounts at views/:uuid
      case 'saved': return 'saved-report'; // /reports/saved/:uuid (reports controller mount)
      case 'demo-sessions': return 'demo-session';
      case 'workflows': return 'workflow';
      case 'workflow-versions': return 'workflow-version';
      case 'pull-requests': return 'pull-request';
      default: return null;
    }
  }

  private inferKindFromPath(path: string): RouteKind {
    const segments = path.split('/').filter(Boolean);
    for (let i = segments.length - 1; i >= 0; i--) {
      const kind = this.segmentToKind(segments[i]);
      if (kind) return kind;
    }
    return null;
  }

  /**
   * Resolve the entity kind of the generic `:uuid` param by the collection
   * segment that immediately PRECEDES its value in the path. This is critical
   * for sub-resource routes: `/tasks/<uuid>/relationships` names a *task*, but a
   * from-the-end scan would wrongly pick `relationships`. Getting this wrong lets
   * a body target (e.g. targetTaskUuid in the caller's own workspace) become the
   * sole workspace authority while the URL entity belongs to a victim workspace.
   */
  private primaryUuidKind(path: string, uuidValue: string): RouteKind {
    const segments = path.split('/').filter(Boolean);
    const idx = segments.lastIndexOf(uuidValue);
    if (idx <= 0) return null;
    return this.segmentToKind(segments[idx - 1]);
  }

  /** Resolve the workspace_id behind a given entity UUID. */
  private async lookup(kind: RouteKind, uuid: string): Promise<number | null> {
    if (!kind) return null;
    const queries: Record<Exclude<RouteKind, null>, string> = {
      workspace: 'SELECT id AS workspace_id FROM workspace WHERE uuid = $1 LIMIT 1',
      project: 'SELECT workspace_id FROM project WHERE uuid = $1 LIMIT 1',
      task: `
        SELECT p.workspace_id AS workspace_id
        FROM task t JOIN project p ON p.id = t.project_id
        WHERE t.uuid = $1 LIMIT 1
      `,
      board: `
        SELECT p.workspace_id AS workspace_id
        FROM board b JOIN project p ON p.id = b.project_id
        WHERE b.uuid = $1 LIMIT 1
      `,
      column: `
        SELECT p.workspace_id AS workspace_id
        FROM board_column bc
          JOIN board b ON b.id = bc.board_id
          JOIN project p ON p.id = b.project_id
        WHERE bc.uuid = $1 LIMIT 1
      `,
      space: 'SELECT workspace_id FROM space WHERE uuid = $1 LIMIT 1',
      folder: `
        SELECT s.workspace_id AS workspace_id
        FROM folder f JOIN space s ON s.id = f.space_id
        WHERE f.uuid = $1 LIMIT 1
      `,
      squad: 'SELECT workspace_id FROM squad WHERE uuid = $1 LIMIT 1',
      comment: `
        SELECT p.workspace_id AS workspace_id
        FROM task_comment c
          JOIN task t ON t.id = c.task_id
          JOIN project p ON p.id = t.project_id
        WHERE c.uuid = $1 LIMIT 1
      `,
      attachment: `
        SELECT p.workspace_id AS workspace_id
        FROM task_attachment a
          JOIN task t ON t.id = a.task_id
          JOIN project p ON p.id = t.project_id
        WHERE a.uuid = $1 LIMIT 1
      `,
      checklist: `
        SELECT p.workspace_id AS workspace_id
        FROM task_checklist cl
          JOIN task t ON t.id = cl.task_id
          JOIN project p ON p.id = t.project_id
        WHERE cl.uuid = $1 LIMIT 1
      `,
      'checklist-item': `
        SELECT p.workspace_id AS workspace_id
        FROM checklist_item ci
          JOIN task_checklist cl ON cl.id = ci.checklist_id
          JOIN task t ON t.id = cl.task_id
          JOIN project p ON p.id = t.project_id
        WHERE ci.uuid = $1 LIMIT 1
      `,
      dependency: `
        SELECT p.workspace_id AS workspace_id
        FROM task_dependency d
          JOIN task t ON t.id = d.predecessor_task_id
          JOIN project p ON p.id = t.project_id
        WHERE d.uuid = $1 LIMIT 1
      `,
      relationship: `
        SELECT p.workspace_id AS workspace_id
        FROM task_relationship r
          JOIN task t ON t.id = r.source_task_id
          JOIN project p ON p.id = t.project_id
        WHERE r.uuid = $1 LIMIT 1
      `,
      'lifecycle-step': `
        SELECT p.workspace_id AS workspace_id
        FROM task_lifecycle_step ls
          JOIN task t ON t.id = ls.task_id
          JOIN project p ON p.id = t.project_id
        WHERE ls.uuid = $1 LIMIT 1
      `,
      list: `
        SELECT p.workspace_id AS workspace_id
        FROM project_list pl JOIN project p ON p.id = pl.project_id
        WHERE pl.uuid = $1 LIMIT 1
      `,
      'time-entry': `
        SELECT p.workspace_id AS workspace_id
        FROM time_entry e
          JOIN task t ON t.id = e.task_id
          JOIN project p ON p.id = t.project_id
        WHERE e.uuid = $1 LIMIT 1
      `,
      'saved-view': 'SELECT workspace_id FROM saved_view WHERE uuid = $1 LIMIT 1',
      'saved-report': 'SELECT workspace_id FROM saved_report WHERE uuid = $1 LIMIT 1',
      'demo-session': `
        SELECT p.workspace_id AS workspace_id
        FROM demo_session d JOIN project p ON p.id = d.project_id
        WHERE d.uuid = $1 LIMIT 1
      `,
      'pull-request': `
        SELECT p.workspace_id AS workspace_id
        FROM task_pull_request pr
          JOIN task t ON t.id = pr.task_id
          JOIN project p ON p.id = t.project_id
        WHERE pr.uuid = $1 LIMIT 1
      `,
      workflow: 'SELECT workspace_id FROM workflow WHERE uuid = $1 LIMIT 1',
      'workflow-version': `
        SELECT w.workspace_id AS workspace_id
        FROM workflow_version wv JOIN workflow w ON w.id = wv.workflow_id
        WHERE wv.uuid = $1 LIMIT 1
      `,
    };

    try {
      const rows = (await this.dataSource.query(queries[kind], [uuid])) as Array<{
        workspace_id?: number | null;
      }>;
      const id = rows[0]?.workspace_id ?? null;
      return typeof id === 'number' ? id : null;
    } catch {
      return null;
    }
  }
}
