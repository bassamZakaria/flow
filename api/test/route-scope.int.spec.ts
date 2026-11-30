/**
 * Every route, enumerated from the running app: an outsider who belongs to no workspace
 * reaching another workspace's entities must get 403 or 404 — never a 2xx, a 400 from a
 * validation pipe (which means the guard let the request through) or a 5xx. A member of that
 * workspace must still get through.
 */
import { randomUUID } from 'crypto';
import { INestApplication, RequestMethod } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { getMetadataStorage } from 'class-validator';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { ClickupSyncModule } from '@/apps/clickup-sync/clickup-sync.module';
import { NotificationsModule } from '@/apps/notifications/notifications.module';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import {
  BODY_FIELD_KINDS,
  PATH_PARAM_KINDS,
  QUERY_FIELD_KINDS,
  RouteKind,
  SEGMENT_KINDS,
  SKIP_WORKSPACE_SCOPE_KEY,
  USER_SCOPED_KEY,
} from '@/apps/auth/workspace-scope.guard';
import { PUBLIC_ROUTE_KEY } from '@/apps/auth/jwt-auth.guard';
import { SYSTEM_ADMIN_KEY } from '@/apps/auth/system-admin.guard';

type Route = { method: RequestMethod; path: string; exempt: boolean; skip: boolean; label: string };
type Ctor = abstract new (...args: never[]) => unknown;

// Routes that may run without a workspace. Adding one needs a security review: its handler
// must scope every read and write to the caller (see @UserScoped()).
const EXEMPT_ROUTES = [
  'DELETE /hr/vacation-requests/:uuid',
  'DELETE /reminders/:uuid',
  'DELETE /tasks/bulk',
  'DELETE /users/:uuid',
  'GET /auth/me',
  'GET /hr/vacation-requests',
  'GET /hr/vacation-requests/:uuid',
  'GET /hr/vacation-requests/calendar',
  'GET /hr/vacation-requests/out-today',
  'GET /hr/vacation-requests/upcoming',
  'GET /notifications',
  'GET /notifications/unread-count',
  'GET /reminders',
  'GET /reports/definitions',
  'GET /time-entries/running',
  'GET /users',
  'GET /users/:uuid',
  'GET /workspaces',
  'PATCH /hr/vacation-requests/:uuid',
  'PATCH /users/:uuid',
  'POST /auth/logout',
  'POST /hr/vacation-requests',
  'POST /hr/vacation-requests/:uuid/approve',
  'POST /hr/vacation-requests/:uuid/reject',
  'POST /invitations/accept',
  'POST /notifications/:uuid/read',
  'POST /notifications/read-all',
  'POST /tasks/bulk',
  'POST /tasks/bulk/move',
  'POST /users',
  'POST /workspaces',
];

// Top-level body/query UUID fields the guard deliberately does not treat as workspace anchors.
const REVIEWED_TOP_LEVEL_FIELDS: Record<string, string> = {
  userUuid: 'a user; services bind it to the caller or require workspace membership',
  assigneeUuid: 'a user; TasksService requires workspace membership',
  assigneeUuids: 'users; TasksService requires workspace membership',
  requesterUuid: 'a user; HR is organisation-wide and binds the requester to the caller',
  deciderUuid: 'a user; HR overrides it with the caller',
  concludedByUuid: 'a user',
  authorUuid: 'a user; comments override it with the caller',
  actorUuid: 'a user filter on the activity feed',
  creatorUuid: 'a user; POST /tasks overrides it with the caller',
  createdByUuid: 'a user; POST /projects overrides it with the caller',
  ownerUuid: 'a user; POST /workspaces overrides it with the caller',
  uuids: 'bulk task ids; checked per task by TasksService.assertBulkWorkspaceAccess',
  parentUuid: 'a parent squad; SquadsService requires it in the same workspace',
  ids: 'board column ids; BoardsService updates only columns of the route board',
  itemUuids: "daily plan item ids; DailyPlannerService rejects ids outside the caller's plan",
  orderedUuids: 'saved view ids; SavedViewsService reorders only views of the route project',
  taskUuids: 'task ids; WorkflowMigrationService rejects ids outside the route project',
  onlyProjectUuids: "a filter over the workflow's own impact list",
};

// Query UUID fields that only narrow a result the guard already scoped to one workspace.
const REVIEWED_QUERY_FIELDS: Record<string, string> = {
  userUuid: 'a user filter, or the running timer, which must be the caller',
  requesterUuid: 'HR is organisation-wide',
  actorUuid: 'a user filter on the activity feed',
  concludedByUuid: 'a user filter on demo sessions',
  assigneeUuid: 'a user filter on the task list',
  taskUuid: 'a filter on time entries already scoped to the workspace',
  boardUuid: 'a filter on a task list already scoped to the route',
  columnUuid: 'a filter on a task list already scoped to the route',
  parentTaskUuid: 'a filter on a task list already scoped to the route',
};

// UUID fields of DTOs nested inside a body. The guard never reads them, even when the name
// matches an anchor, so each one needs a service that resolves it inside the checked entity.
const REVIEWED_NESTED_FIELDS: Record<string, string> = {
  'CreateTaskLifecycleStepDto.stepUuid': "TasksService requires the step in the task's own workflow version",
  'CreateTaskLifecycleStepDto.assigneeUuids': 'TasksService requires workspace membership',
  'PhaseInputDto.uuid': 'resolved only within the route workflow version',
  'StepInputDto.uuid': 'resolved only within the route workflow version',
  'StepInputDto.phaseUuid': 'resolved only within the route workflow version',
  'ConnectionInputDto.uuid': 'resolved only within the route workflow version',
  'ConnectionInputDto.fromStepUuid': 'resolved only within the route workflow version',
  'ConnectionInputDto.toStepUuid': 'resolved only within the route workflow version',
  'CreateDemoSessionTaskDto.taskUuid': 'DemosService requires each task in the route project',
};

// Route params the guard does not resolve. Each handler scopes the id inside the entity the
// guard already checked, or to the caller.
const REVIEWED_UNTYPED_PARAMS: Record<string, string> = {
  'DELETE /daily-plans/items/:itemUuid :itemUuid': "DailyPlannerService looks the item up only in the caller's plan for the query workspace",
  'DELETE /hr/vacation-requests/:uuid :uuid': 'HR is organisation-wide (docs/security/workspace-scope.md)',
  'DELETE /projects/:uuid/allowlist/:domainUuid :domainUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'DELETE /reminders/:uuid :uuid': 'exempt route; the handler scopes the id to the caller',
  'DELETE /spaces/:uuid/allowlist/:domainUuid :domainUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'DELETE /squads/:uuid/members/:userUuid :userUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'DELETE /tasks/:uuid/watchers/:userUuid :userUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'DELETE /users/:uuid :uuid': 'system admin only',
  'DELETE /workspaces/:uuid/members/:userUuid :userUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'DELETE /workspaces/:workspaceUuid/agents/:agentUuid/keys/:keyUuid :agentUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'DELETE /workspaces/:workspaceUuid/agents/:agentUuid/keys/:keyUuid :keyUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'DELETE /workspaces/:workspaceUuid/clickup-sync/mappings/:mappingUuid :mappingUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'DELETE /workspaces/:workspaceUuid/invitations/:invitationUuid :invitationUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'GET /hr/vacation-requests/:uuid :uuid': 'HR is organisation-wide (docs/security/workspace-scope.md)',
  'GET /squads/for-user/:userUuid :userUuid': 'a user; the squads listed are limited to the query workspace',
  'GET /users/:uuid :uuid': 'self only',
  'GET /workspaces/:workspaceUuid/clickup-sync/mappings/:mappingUuid/statuses :mappingUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'GET /workspaces/:workspaceUuid/clickup-sync/runs/:runUuid :runUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'GET /workspaces/:workspaceUuid/standup/reports/:uuid :uuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'PATCH /daily-plans/items/:itemUuid :itemUuid': "DailyPlannerService looks the item up only in the caller's plan for the query workspace",
  'PATCH /hr/vacation-requests/:uuid :uuid': 'HR is organisation-wide (docs/security/workspace-scope.md)',
  'PATCH /squads/:uuid/members/:userUuid :userUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'PATCH /users/:uuid :uuid': 'self only',
  'PATCH /workspaces/:uuid/members/:userUuid :userUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'PATCH /workspaces/:uuid/members/:userUuid/github-login :userUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'PATCH /workspaces/:workspaceUuid/clickup-sync/mappings/:mappingUuid :mappingUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'POST /hr/vacation-requests/:uuid/approve :uuid': 'HR is organisation-wide (docs/security/workspace-scope.md); needs a system admin',
  'POST /hr/vacation-requests/:uuid/reject :uuid': 'HR is organisation-wide (docs/security/workspace-scope.md); needs a system admin',
  'POST /notifications/:uuid/read :uuid': 'exempt route; the handler scopes the id to the caller',
  'POST /workspaces/:workspaceUuid/agents/:agentUuid/keys :agentUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'POST /workspaces/:workspaceUuid/clickup-sync/conflicts/:conflictUuid/resolve :conflictUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
  'POST /workspaces/:workspaceUuid/invitations/:invitationUuid/resend :invitationUuid': 'the guard checks the parent entity and the service looks the id up only inside it',
};

const CANARY = 'CANARY-HIDDEN-7f3a';

// Required query values for read routes the content sweep calls.
const SWEEP_QUERY: Record<string, Record<string, string>> = {
  'GET /time-entries/reports/timesheet-weekly': { weekStart: '2026-11-23' },
  'GET /pull-requests/lookup': { repo: 'example/rs', number: '1' },
  'GET /hr/vacation-requests/calendar': { from: '2026-11-01', to: '2026-11-30' },
};

// Read routes the content sweep cannot call with valid input. Each one names why that is safe.
const SWEEP_SKIPPED: Record<string, string> = {
  'GET /tasks/:uuid/migration-preview': 'needs a workflow version; returns workflow steps, not project content',
  'GET /projects/:uuid/migration-preview': 'needs a workflow version; returns workflow steps, not project content',
};

describe('Route scope (every route)', () => {
  let app: INestApplication;
  let outsiderToken: string;
  let ownerToken: string;
  let hiddenMemberToken: string;
  let routes: Route[];
  const bodyDtos = new Set<Ctor>();
  const queryDtos = new Set<Ctor>();
  const realIds: Partial<Record<RouteKind, string>> = {};
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp({ extraImports: [ClickupSyncModule, NotificationsModule, DiscoveryModule] });
    const owner = await mintTestToken(app, 'rs-owner@isolation.test');
    ownerToken = owner.token;
    const ws = await app.get(WorkspacesService).create({
      ownerUuid: owner.user.uuid,
      name: 'Route scope B',
    } as Parameters<WorkspacesService['create']>[0]);
    const spaces = await app.get(SpacesService).listForWorkspace(ws.uuid, {
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<SpacesService['listForWorkspace']>[1]);
    const project = await app.get(ProjectsService).create({
      workspaceUuid: ws.uuid,
      spaceUuid: spaces.items[0].uuid,
      name: 'Route scope project',
      key: 'RSP',
    } as Parameters<ProjectsService['create']>[0]);
    const as = (r: request.Test) => r.set('Authorization', `Bearer ${ownerToken}`);
    const task = await as(http().post('/tasks')).send({ projectUuid: project.uuid, title: 'Route scope task' });
    const comment = await as(http().post(`/tasks/${task.body.data.uuid}/comments`)).send({ content: 'hello' });
    const view = await as(http().post(`/projects/${project.uuid}/views`)).send({ name: 'Board', viewType: 'board' });

    const hiddenProject = await app.get(ProjectsService).create({
      workspaceUuid: ws.uuid,
      spaceUuid: spaces.items[0].uuid,
      name: `${CANARY} project`,
      key: 'RSH',
    } as Parameters<ProjectsService['create']>[0]);
    await as(http().post(`/projects/${hiddenProject.uuid}/allowlist`)).send({ domain: 'isolation.test' });
    const hiddenTask = await as(http().post('/tasks')).send({ projectUuid: hiddenProject.uuid, title: `${CANARY} task` });
    await as(http().post(`/tasks/${hiddenTask.body.data.uuid}/comments`)).send({ content: `${CANARY} comment` });
    const taskUuid = task.body.data.uuid as string;
    const dep = await as(http().post(`/tasks/${taskUuid}/dependencies`)).send({ successorUuid: hiddenTask.body.data.uuid });
    const rel = await as(http().post(`/tasks/${taskUuid}/relationships`)).send({ targetTaskUuid: hiddenTask.body.data.uuid });
    await as(http().post('/tasks')).send({ projectUuid: hiddenProject.uuid, title: `${CANARY} subtask`, parentTaskUuid: taskUuid });
    await as(http().post(`/tasks/${hiddenTask.body.data.uuid}/pull-requests`)).send({ url: 'https://github.com/example/rs/pull/1' });
    await as(http().post(`/tasks/${taskUuid}/pull-requests`)).send({ url: 'https://github.com/example/rs/pull/1' });
    const hiddenMember = await mintTestToken(app, 'rs-hidden@acme.com');
    await app.get(WorkspacesService).addMember(ws.uuid, { userUuid: hiddenMember.user.uuid, role: WorkspaceRole.Member });
    hiddenMemberToken = hiddenMember.token;
    await as(http().post(`/tasks/${taskUuid}/watchers`)).send({ userUuid: hiddenMember.user.uuid });
    await as(http().post(`/tasks/${hiddenTask.body.data.uuid}/comments`)).send({
      content: `${CANARY} mention @[Hidden](${hiddenMember.user.uuid})`,
    });
    realIds[RouteKind.Dependency] = dep.body.data.uuid;
    realIds[RouteKind.Relationship] = rel.body.data.uuid;
    realIds[RouteKind.Workspace] = ws.uuid;
    realIds[RouteKind.Space] = spaces.items[0].uuid;
    realIds[RouteKind.Project] = project.uuid;
    realIds[RouteKind.Task] = task.body.data.uuid;
    realIds[RouteKind.Comment] = comment.body.data.uuid;
    realIds[RouteKind.SavedView] = view.body.data.uuid;

    outsiderToken = (await mintTestToken(app, 'rs-outsider@isolation.test')).token;

    const discovery = app.get(DiscoveryService);
    const reflector = app.get(Reflector);
    const scanner = new MetadataScanner();
    routes = [];
    for (const wrapper of discovery.getControllers()) {
      const instance = wrapper.instance as Record<string, unknown> | undefined;
      if (!instance) continue;
      const cls = instance.constructor;
      const proto = Object.getPrototypeOf(instance) as object;
      const base = reflector.get<string>(PATH_METADATA, cls);
      for (const name of scanner.getAllMethodNames(proto)) {
        const handler = instance[name] as () => unknown;
        const sub = reflector.get<string>(PATH_METADATA, handler);
        if (sub === undefined) continue;
        const paramTypes = (Reflect.getMetadata('design:paramtypes', proto, name) ?? []) as Ctor[];
        const args = (Reflect.getMetadata(ROUTE_ARGS_METADATA, cls, name) ?? {}) as Record<string, { index: number; data?: unknown }>;
        for (const [key, arg] of Object.entries(args)) {
          const type = Number(key.split(':')[0]);
          if (arg.data !== undefined || !paramTypes[arg.index]) continue;
          if (type === RouteParamtypes.BODY) bodyDtos.add(paramTypes[arg.index]);
          if (type === RouteParamtypes.QUERY) queryDtos.add(paramTypes[arg.index]);
        }
        const flag = (key: string) => !!reflector.getAllAndOverride<boolean>(key, [handler, cls]);
        if (flag(PUBLIC_ROUTE_KEY)) continue;
        const method = reflector.get<RequestMethod>(METHOD_METADATA, handler);
        const path = '/' + [base, sub].filter((p) => p && p !== '/').join('/');
        routes.push({
          method,
          path,
          exempt: flag(USER_SCOPED_KEY) || flag(SYSTEM_ADMIN_KEY) || flag(SKIP_WORKSPACE_SCOPE_KEY),
          skip: flag(SKIP_WORKSPACE_SCOPE_KEY),
          label: `${RequestMethod[method]} ${path}`,
        });
      }
    }
  });

  afterAll(async () => {
    await app.close();
  });

  const paramKind = (path: string, name: string): RouteKind | undefined => {
    if (name !== 'uuid') return PATH_PARAM_KINDS[name];
    const segs = path.split('/').filter(Boolean);
    const idx = segs.indexOf(':uuid');
    return idx > 0 ? SEGMENT_KINDS[segs[idx - 1]] : undefined;
  };

  const realPath = (path: string): string | null => {
    let complete = true;
    const filled = path.replace(/:([A-Za-z]+)/g, (_m, name: string) => {
      const id = realIds[paramKind(path, name) as RouteKind];
      if (!id) complete = false;
      return id ?? '';
    });
    return complete ? filled : null;
  };

  const hasPathAnchor = (path: string) =>
    path
      .split('/')
      .filter(Boolean)
      .some((seg, i, segs) =>
        seg === ':uuid' ? i > 0 && segs[i - 1] in SEGMENT_KINDS : seg.startsWith(':') && seg.slice(1) in PATH_PARAM_KINDS,
      );

  // Routes with no anchor in the path take the workspace from the query; others reject
  // unknown query fields, so only those get one.
  const memberQuery = (route: Route): Record<string, string> => ({
    ...(route.exempt || hasPathAnchor(route.path) ? {} : { workspaceUuid: realIds[RouteKind.Workspace]! }),
    ...SWEEP_QUERY[route.label],
  });

  const anyPath = (path: string) =>
    path.replace(/:([A-Za-z]+)/g, (_m, name: string) => realIds[paramKind(path, name) as RouteKind] ?? randomUUID());

  const sendOnce = (route: Route, path: string, token: string, anchors: Record<string, string>, body: boolean) => {
    const verb = RequestMethod[route.method].toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
    const req = http()[verb](path).set('Authorization', `Bearer ${token}`);
    if (Object.keys(anchors).length === 0) return req;
    return body ? req.query(anchors).send(anchors) : req.query(anchors);
  };

  // A dropped socket is not a response; retry it so a transport hiccup cannot fail or pass a check.
  const send = async (route: Route, path: string, token: string, anchors: Record<string, string> = {}, body = true) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await sendOnce(route, path, token, anchors, body);
      } catch (err) {
        if (attempt >= 3) throw new Error(`${route.label}: ${(err as Error).message}`);
      }
    }
  };

  it('enumerates the API', () => {
    expect(routes.length).toBeGreaterThan(200);
  });

  it('keeps the exempt route list reviewed', () => {
    expect(routes.filter((r) => r.exempt).map((r) => r.label).sort()).toEqual([...EXEMPT_ROUTES].sort());
  });

  it("denies an outsider on every route that names another workspace's entities", async () => {
    const anchors = {
      workspaceUuid: realIds[RouteKind.Workspace]!,
      projectUuid: realIds[RouteKind.Project]!,
      taskUuid: realIds[RouteKind.Task]!,
    };
    const leaks: string[] = [];
    for (const route of routes) {
      if (route.skip) continue;
      const res = await send(route, anyPath(route.path), outsiderToken, anchors);
      if (res.status !== 403 && res.status !== 404) leaks.push(`${route.label} -> ${res.status}`);
    }
    expect(leaks).toEqual([]);
  });

  it('denies an outsider on every non-exempt route that names nothing in the body or query', async () => {
    const leaks: string[] = [];
    for (const route of routes.filter((r) => !r.exempt)) {
      const res = await send(route, anyPath(route.path), outsiderToken);
      if (res.status !== 403 && res.status !== 404) leaks.push(`${route.label} -> ${res.status}`);
    }
    expect(leaks).toEqual([]);
  });

  it('lets the workspace owner through every read route whose ids exist', async () => {
    const blocked: string[] = [];
    let checked = 0;
    for (const route of routes.filter((r) => r.method === RequestMethod.GET && !r.exempt)) {
      const path = realPath(route.path);
      if (!path) continue;
      checked++;
      const res = await send(route, path, ownerToken, memberQuery(route), false);
      const message = res.body?.error?.message as string | undefined;
      const guardDenied = res.status === 403 || (res.status === 404 && message === 'Resource not found');
      if (guardDenied || res.status >= 500) blocked.push(`${route.label} -> ${res.status} ${message ?? ''}`);
    }
    expect(checked).toBeGreaterThan(40);
    expect(blocked).toEqual([]);
  });

  it('shows a member hidden by an allowlist nothing from that project on any read route', async () => {
    const leaks: string[] = [];
    let checked = 0;
    for (const route of routes.filter((r) => r.method === RequestMethod.GET && !(r.label in SWEEP_SKIPPED))) {
      const path = realPath(route.path);
      if (!path) continue;
      checked++;
      const res = await send(route, path, hiddenMemberToken, memberQuery(route), false);
      if (res.status === 400) leaks.push(`${route.label} -> 400 (request not checked)`);
      if (JSON.stringify(res.body ?? '').includes(CANARY)) leaks.push(`${route.label} -> ${res.status}`);
    }
    expect(checked).toBeGreaterThan(40);
    expect(leaks).toEqual([]);
  });

  it('types every route param or has it reviewed', () => {
    const untyped: string[] = [];
    for (const route of routes) {
      const segs = route.path.split('/').filter(Boolean);
      segs.forEach((seg, i) => {
        if (!seg.startsWith(':')) return;
        const name = seg.slice(1);
        const typed = name === 'uuid' ? i > 0 && segs[i - 1] in SEGMENT_KINDS : name in PATH_PARAM_KINDS;
        const key = `${route.label} ${seg}`;
        if (!typed && !(key in REVIEWED_UNTYPED_PARAMS)) untyped.push(key);
      });
    }
    expect(untyped.sort()).toEqual([]);
  });

  it('knows every UUID field a request DTO accepts', () => {
    const storage = getMetadataStorage() as unknown as {
      validationMetadatas: Map<Ctor, Array<{ name?: string; propertyName: string; target: Ctor }>>;
    };
    const isOrExtends = (dtos: Set<Ctor>, target: Ctor) =>
      [...dtos].some((d) => d === target || d.prototype instanceof target);
    const topBody = new Set([...Object.keys(BODY_FIELD_KINDS), ...Object.keys(REVIEWED_TOP_LEVEL_FIELDS)]);
    const topQuery = new Set([...Object.keys(QUERY_FIELD_KINDS), ...Object.keys(REVIEWED_QUERY_FIELDS)]);
    const unknown = new Set<string>();
    for (const metas of storage.validationMetadatas.values()) {
      for (const m of metas) {
        if (m.name !== 'isUuid') continue;
        const key = `${m.target.name}.${m.propertyName}`;
        const inBody = isOrExtends(bodyDtos, m.target);
        const inQuery = isOrExtends(queryDtos, m.target);
        if (inBody && !topBody.has(m.propertyName)) unknown.add(`body ${key}`);
        if (inQuery && !topQuery.has(m.propertyName)) unknown.add(`query ${key}`);
        // Mapped types (PartialType, OmitType…) copy metadata onto the class they return, so an
        // intermediate class that no route uses directly is checked through that result.
        const intermediate = /TypeClass$/.test(m.target.name);
        if (!inBody && !inQuery && !intermediate && !(key in REVIEWED_NESTED_FIELDS)) unknown.add(`nested ${key}`);
      }
    }
    expect([...unknown].sort()).toEqual([]);
    const declared = new Set<string>();
    for (const metas of storage.validationMetadatas.values()) {
      for (const m of metas) if (m.name === 'isUuid') declared.add(`${m.target.name}.${m.propertyName}`);
    }
    expect(Object.keys(REVIEWED_NESTED_FIELDS).filter((k) => !declared.has(k))).toEqual([]);
  });
});
