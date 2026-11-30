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
import { isUUID } from 'class-validator';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionKey } from '@/common/enums/permission.enums';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import { JwtPayload } from './jwt.util';
import { REQUIRE_PERMISSION_KEY } from './require-permission.decorator';
import { SYSTEM_ADMIN_KEY } from './system-admin.guard';

/** Metadata key for @MinRole(...). */
export const MIN_ROLE_KEY = 'workspaceMinRole';
/** Skip the workspace-scope check (route has no workspace-scoped entity). */
export const SKIP_WORKSPACE_SCOPE_KEY = 'skipWorkspaceScope';
export const USER_SCOPED_KEY = 'userScoped';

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

// Security: the guard denies any request it cannot tie to a workspace. @UserScoped() lets a
// route run without one, so its handler must scope every read and write to the caller itself.
export const UserScoped = () => SetMetadata(USER_SCOPED_KEY, true);

export const AGENT_KEY_ALLOWED_KEY = 'agentKeyAllowed';
export const AgentKeyAllowed = () => SetMetadata(AGENT_KEY_ALLOWED_KEY, true);

const ROLE_RANK: Record<WorkspaceRole, number> = {
  [WorkspaceRole.Viewer]: 1,
  [WorkspaceRole.Member]: 2,
  [WorkspaceRole.Admin]: 3,
  [WorkspaceRole.Owner]: 4,
};

export enum RouteKind {
  Workspace = 'workspace',
  Project = 'project',
  Task = 'task',
  Board = 'board',
  Column = 'column',
  Space = 'space',
  Folder = 'folder',
  Squad = 'squad',
  Comment = 'comment',
  Attachment = 'attachment',
  Checklist = 'checklist',
  ChecklistItem = 'checklist-item',
  Dependency = 'dependency',
  Relationship = 'relationship',
  LifecycleStep = 'lifecycle-step',
  List = 'list',
  TimeEntry = 'time-entry',
  SavedView = 'saved-view',
  SavedReport = 'saved-report',
  DemoSession = 'demo-session',
  Workflow = 'workflow',
  WorkflowVersion = 'workflow-version',
  PullRequest = 'pull-request',
}

export const PATH_PARAM_KINDS: Record<string, RouteKind> = {
  workspaceUuid: RouteKind.Workspace,
  projectUuid: RouteKind.Project,
  taskUuid: RouteKind.Task,
  boardUuid: RouteKind.Board,
  columnUuid: RouteKind.Column,
  spaceUuid: RouteKind.Space,
  folderUuid: RouteKind.Folder,
  squadUuid: RouteKind.Squad,
  listUuid: RouteKind.List,
};

// Security: every body field naming a workspace entity must be listed here so it joins the
// "all must agree" workspace check and the allowlist check. test/route-scope.int.spec.ts fails
// when a request DTO declares a UUID field that is neither here nor reviewed there.
export const BODY_FIELD_KINDS: Record<string, RouteKind> = {
  workspaceUuid: RouteKind.Workspace,
  projectUuid: RouteKind.Project,
  spaceUuid: RouteKind.Space,
  folderUuid: RouteKind.Folder,
  listUuid: RouteKind.List,
  projectListUuid: RouteKind.List,
  boardUuid: RouteKind.Board,
  columnUuid: RouteKind.Column,
  boardColumnUuid: RouteKind.Column,
  taskUuid: RouteKind.Task,
  successorUuid: RouteKind.Task,
  targetTaskUuid: RouteKind.Task,
  beforeUuid: RouteKind.Task,
  afterUuid: RouteKind.Task,
  parentTaskUuid: RouteKind.Task,
  timeEntryUuid: RouteKind.TimeEntry,
  taskCommentUuid: RouteKind.Comment,
  workflowUuid: RouteKind.Workflow,
  workflowVersionUuid: RouteKind.WorkflowVersion,
  targetVersionUuid: RouteKind.WorkflowVersion,
  cloneFromVersionUuid: RouteKind.WorkflowVersion,
};

export const QUERY_FIELD_KINDS: Record<string, RouteKind> = {
  workspaceUuid: RouteKind.Workspace,
  targetVersionUuid: RouteKind.WorkflowVersion,
};

// A query projectUuid is only a filter when anything else anchors the request; it anchors the
// request only for routes that name nothing else.
export const QUERY_FALLBACK_KINDS: Record<string, RouteKind> = {
  projectUuid: RouteKind.Project,
};

const SEGMENT_KINDS: Record<string, RouteKind> = {
  workspaces: RouteKind.Workspace,
  projects: RouteKind.Project,
  tasks: RouteKind.Task,
  boards: RouteKind.Board,
  columns: RouteKind.Column,
  spaces: RouteKind.Space,
  folders: RouteKind.Folder,
  squads: RouteKind.Squad,
  comments: RouteKind.Comment,
  attachments: RouteKind.Attachment,
  checklists: RouteKind.Checklist,
  'checklist-items': RouteKind.ChecklistItem,
  dependencies: RouteKind.Dependency,
  relationships: RouteKind.Relationship,
  'lifecycle-steps': RouteKind.LifecycleStep,
  lists: RouteKind.List,
  'time-entries': RouteKind.TimeEntry,
  'saved-views': RouteKind.SavedView,
  views: RouteKind.SavedView,
  saved: RouteKind.SavedReport,
  'demo-sessions': RouteKind.DemoSession,
  workflows: RouteKind.Workflow,
  'workflow-versions': RouteKind.WorkflowVersion,
  'pull-requests': RouteKind.PullRequest,
};

const PROJECT_COLS = 'p.workspace_id AS workspace_id, p.uuid AS project_uuid, s.uuid AS space_uuid';
const SPACE_JOIN = 'LEFT JOIN space s ON s.id = p.space_id';
const viaTask = (from: string, where: string) => `
  SELECT ${PROJECT_COLS}
  FROM ${from}
    JOIN project p ON p.id = t.project_id ${SPACE_JOIN}
  WHERE ${where} = $1 LIMIT 1`;

const LOOKUPS: Record<RouteKind, string> = {
  [RouteKind.Workspace]: 'SELECT id AS workspace_id, NULL AS project_uuid, NULL AS space_uuid FROM workspace WHERE uuid = $1 LIMIT 1',
  [RouteKind.Project]: `SELECT ${PROJECT_COLS} FROM project p ${SPACE_JOIN} WHERE p.uuid = $1 LIMIT 1`,
  [RouteKind.Task]: viaTask('task t', 't.uuid'),
  [RouteKind.Board]: `SELECT ${PROJECT_COLS} FROM board b JOIN project p ON p.id = b.project_id ${SPACE_JOIN} WHERE b.uuid = $1 LIMIT 1`,
  [RouteKind.Column]: `
    SELECT ${PROJECT_COLS}
    FROM board_column bc JOIN board b ON b.id = bc.board_id JOIN project p ON p.id = b.project_id ${SPACE_JOIN}
    WHERE bc.uuid = $1 LIMIT 1`,
  [RouteKind.Space]: 'SELECT s.workspace_id AS workspace_id, NULL AS project_uuid, s.uuid AS space_uuid FROM space s WHERE s.uuid = $1 LIMIT 1',
  [RouteKind.Folder]: `
    SELECT s.workspace_id AS workspace_id, NULL AS project_uuid, s.uuid AS space_uuid
    FROM folder f JOIN space s ON s.id = f.space_id WHERE f.uuid = $1 LIMIT 1`,
  [RouteKind.Squad]: 'SELECT workspace_id, NULL AS project_uuid, NULL AS space_uuid FROM squad WHERE uuid = $1 LIMIT 1',
  [RouteKind.Comment]: viaTask('task_comment c JOIN task t ON t.id = c.task_id', 'c.uuid'),
  [RouteKind.Attachment]: viaTask('task_attachment a JOIN task t ON t.id = a.task_id', 'a.uuid'),
  [RouteKind.Checklist]: viaTask('task_checklist cl JOIN task t ON t.id = cl.task_id', 'cl.uuid'),
  [RouteKind.ChecklistItem]: viaTask(
    'checklist_item ci JOIN task_checklist cl ON cl.id = ci.checklist_id JOIN task t ON t.id = cl.task_id',
    'ci.uuid',
  ),
  [RouteKind.Dependency]: viaTask('task_dependency d JOIN task t ON t.id = d.predecessor_task_id', 'd.uuid'),
  [RouteKind.Relationship]: viaTask('task_relationship r JOIN task t ON t.id = r.source_task_id', 'r.uuid'),
  [RouteKind.LifecycleStep]: viaTask('task_lifecycle_step ls JOIN task t ON t.id = ls.task_id', 'ls.uuid'),
  [RouteKind.List]: `SELECT ${PROJECT_COLS} FROM project_list pl JOIN project p ON p.id = pl.project_id ${SPACE_JOIN} WHERE pl.uuid = $1 LIMIT 1`,
  [RouteKind.TimeEntry]: viaTask('time_entry e JOIN task t ON t.id = e.task_id', 'e.uuid'),
  [RouteKind.SavedView]: 'SELECT workspace_id, NULL AS project_uuid, NULL AS space_uuid FROM saved_view WHERE uuid = $1 LIMIT 1',
  [RouteKind.SavedReport]: 'SELECT workspace_id, NULL AS project_uuid, NULL AS space_uuid FROM saved_report WHERE uuid = $1 LIMIT 1',
  [RouteKind.DemoSession]: `SELECT ${PROJECT_COLS} FROM demo_session d JOIN project p ON p.id = d.project_id ${SPACE_JOIN} WHERE d.uuid = $1 LIMIT 1`,
  [RouteKind.PullRequest]: viaTask('task_pull_request pr JOIN task t ON t.id = pr.task_id', 'pr.uuid'),
  [RouteKind.Workflow]: 'SELECT workspace_id, NULL AS project_uuid, NULL AS space_uuid FROM workflow WHERE uuid = $1 LIMIT 1',
  [RouteKind.WorkflowVersion]: `
    SELECT w.workspace_id AS workspace_id, NULL AS project_uuid, NULL AS space_uuid
    FROM workflow_version wv JOIN workflow w ON w.id = wv.workflow_id WHERE wv.uuid = $1 LIMIT 1`,
};

type Anchor = { kind: RouteKind; uuid: string };
type ResolvedAnchor = { workspace_id: number; project_uuid: string | null; space_uuid: string | null };

/**
 * Resolves the target workspace from every entity id in the route, body and query, then
 * enforces that `req.user` has a `workspace_member` row with role ≥ the handler's minimum
 * role, the handler's permission, and the domain allowlists of every project and space the
 * request touches. Fails closed: an unknown id is a 404, a request tied to no workspace is a
 * 403 unless the route is `@UserScoped()`, and a lookup error propagates.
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
    const targets = [context.getHandler(), context.getClass()];
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_WORKSPACE_SCOPE_KEY, targets);
    const req = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const keyWorkspaceId = req.user?.apiKeyWorkspaceId;
    // Agent keys fail closed: only routes vetted with @AgentKeyAllowed() accept them, because
    // query/body workspace anchors could otherwise point an arbitrary route at the key's workspace.
    if (keyWorkspaceId !== undefined) {
      const allowed = this.reflector.getAllAndOverride<boolean>(AGENT_KEY_ALLOWED_KEY, targets);
      if (!allowed) ExceptionUtility.forbidden('This endpoint is not available to agent API keys');
    }
    if (skip) return true;

    // No user means the route is `@Public()`. There's no identity to enforce on.
    if (!req.user) return true;

    const resolved = await this.resolveAnchors(req);
    if (resolved.length === 0) {
      const userScoped =
        this.reflector.getAllAndOverride<boolean>(USER_SCOPED_KEY, targets) ||
        this.reflector.getAllAndOverride<boolean>(SYSTEM_ADMIN_KEY, targets);
      if (!userScoped) ExceptionUtility.forbidden('This request is not tied to a workspace');
      return true;
    }
    const workspaceId = resolved[0].workspace_id;
    if (resolved.some((r) => r.workspace_id !== workspaceId)) {
      ExceptionUtility.forbidden('Conflicting workspace identifiers in request');
    }
    if (keyWorkspaceId !== undefined && keyWorkspaceId !== workspaceId) {
      ExceptionUtility.forbidden('This API key belongs to another workspace');
    }

    const userId = await this.resolveUserId(req);
    if (userId === null) ExceptionUtility.forbidden('User account not found');

    const membership = (await this.dataSource.query(
      'SELECT role FROM workspace_member WHERE workspace_id = $1 AND user_id = $2 LIMIT 1',
      [workspaceId, userId],
    )) as Array<{ role?: string }>;
    const role = membership[0]?.role as WorkspaceRole | undefined;
    if (!role) ExceptionUtility.forbidden('Not a member of this workspace');

    const handlerMinRole =
      this.reflector.getAllAndOverride<WorkspaceRole>(MIN_ROLE_KEY, targets) ??
      this.defaultMinRole(req.method);
    if (ROLE_RANK[role!] < ROLE_RANK[handlerMinRole]) {
      ExceptionUtility.forbidden(`Requires ${handlerMinRole} role on this workspace (have ${role})`);
    }

    const requiredPermission = this.reflector.getAllAndOverride<PermissionKey>(
      REQUIRE_PERMISSION_KEY,
      targets,
    );
    if (requiredPermission) {
      const allowed = await this.permissions.canByWorkspaceId(workspaceId, role!, requiredPermission);
      if (!allowed) {
        ExceptionUtility.forbidden(
          `Permission '${requiredPermission}' is disabled for role ${role} on this workspace`,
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
    reqCtx.workspaceRole = role;
    reqCtx.workspaceUuid = await this.resolveWorkspaceUuid(workspaceId);

    await this.checkAllowlist(req, role!, resolved);

    return true;
  }

  private async checkAllowlist(
    req: Request & { user?: JwtPayload },
    workspaceRole: WorkspaceRole,
    resolved: ResolvedAnchor[],
  ): Promise<void> {
    if (workspaceRole === WorkspaceRole.Owner || workspaceRole === WorkspaceRole.Admin) return;
    const email = req.user?.email ?? (await this.resolveUserEmail(req));
    const checks = new Map<string, { type: AllowlistResourceType; uuid: string }>();
    for (const r of resolved) {
      if (r.project_uuid) checks.set(`p:${r.project_uuid}`, { type: AllowlistResourceType.Project, uuid: r.project_uuid });
      if (r.space_uuid) checks.set(`s:${r.space_uuid}`, { type: AllowlistResourceType.Space, uuid: r.space_uuid });
    }
    for (const c of checks.values()) {
      if (!(await this.allowlists.isAllowed(c.type, c.uuid, email))) ExceptionUtility.notFound('Resource');
    }
  }

  private async resolveUserEmail(req: Request & { user?: JwtPayload }): Promise<string | null> {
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
    const rows = (await this.dataSource.query(
      'SELECT uuid FROM workspace WHERE id = $1 LIMIT 1',
      [workspaceId],
    )) as Array<{ uuid: string }>;
    return rows[0]?.uuid ?? null;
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

  private anchorsFrom(source: Record<string, unknown>, kinds: Record<string, RouteKind>): Anchor[] {
    const anchors: Anchor[] = [];
    for (const [field, kind] of Object.entries(kinds)) {
      const value = source[field];
      if (value === undefined || value === null) continue;
      if (typeof value !== 'string' || !isUUID(value)) ExceptionUtility.badRequest(`Invalid ${field}`);
      anchors.push({ kind, uuid: value as string });
    }
    return anchors;
  }

  private collectAnchors(req: Request): Anchor[] {
    const anchors: Anchor[] = [];
    const add = (source: Record<string, unknown>, kinds: Record<string, RouteKind>) => {
      anchors.push(...this.anchorsFrom(source, kinds));
    };
    const params = (req.params ?? {}) as Record<string, unknown>;
    add(params, PATH_PARAM_KINDS);
    // The generic :uuid param must join the "all must agree" check, or a body target in the
    // caller's own workspace would become the sole workspace authority for the URL's entity.
    const primaryKind = this.primaryUuidKind(this.routeSegments(req));
    if (primaryKind) add(params, { uuid: primaryKind });
    const body = req.body;
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      add(body as Record<string, unknown>, BODY_FIELD_KINDS);
    }
    add((req.query ?? {}) as Record<string, unknown>, QUERY_FIELD_KINDS);
    return anchors;
  }

  private async resolveAnchors(req: Request): Promise<ResolvedAnchor[]> {
    let anchors = this.collectAnchors(req);
    if (anchors.length === 0) {
      anchors = this.anchorsFrom((req.query ?? {}) as Record<string, unknown>, QUERY_FALLBACK_KINDS);
    }
    const resolved: ResolvedAnchor[] = [];
    for (const a of anchors) {
      const rows = (await this.dataSource.query(LOOKUPS[a.kind], [a.uuid])) as ResolvedAnchor[];
      if (!rows[0] || typeof rows[0].workspace_id !== 'number') ExceptionUtility.notFound('Resource');
      resolved.push(rows[0]);
    }
    return resolved;
  }

  // Security: read the declared route pattern, never the raw URL. Express matches routes
  // case-insensitively and decodes params, so raw-path matching let /TASKS/<uuid> or a
  // percent-encoded id skip workspace resolution entirely.
  private routeSegments(req: Request): string[] {
    const pattern = (req.route as { path?: unknown } | undefined)?.path;
    return typeof pattern === 'string' ? pattern.split('/').filter(Boolean) : [];
  }

  /**
   * Resolve the entity kind of the generic `:uuid` param by the collection segment that
   * immediately PRECEDES it in the route pattern. Critical for sub-resource routes:
   * `tasks/:uuid/relationships` names a *task*; picking `relationships` would let a body
   * target in the caller's own workspace become the sole workspace authority.
   */
  private primaryUuidKind(segments: string[]): RouteKind | null {
    const idx = segments.indexOf(':uuid');
    if (idx <= 0) return null;
    return SEGMENT_KINDS[segments[idx - 1]] ?? null;
  }
}
