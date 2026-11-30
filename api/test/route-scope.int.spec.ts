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
import {
  BODY_FIELD_KINDS,
  PATH_PARAM_KINDS,
  QUERY_FIELD_KINDS,
  RouteKind,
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
  'CreateDemoSessionTaskDto.timeEntryUuid': 'DemosService requires the entry on that task',
  'CreateDemoSessionTaskDto.taskCommentUuid': 'DemosService requires the comment on that task',
};

describe('Route scope (every route)', () => {
  let app: INestApplication;
  let outsiderToken: string;
  let ownerToken: string;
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

  const SEGMENT_KINDS: Record<string, RouteKind> = {
    workspaces: RouteKind.Workspace,
    projects: RouteKind.Project,
    tasks: RouteKind.Task,
    spaces: RouteKind.Space,
    comments: RouteKind.Comment,
    views: RouteKind.SavedView,
  };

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

  const anyPath = (path: string) =>
    path.replace(/:([A-Za-z]+)/g, (_m, name: string) => realIds[paramKind(path, name) as RouteKind] ?? randomUUID());

  const send = (route: Route, path: string, token: string, anchors: Record<string, string> = {}, body = true) => {
    const verb = RequestMethod[route.method].toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
    const req = http()[verb](path).set('Authorization', `Bearer ${token}`);
    if (Object.keys(anchors).length === 0) return req;
    return body ? req.query(anchors).send(anchors) : req.query(anchors);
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
      const res = await send(route, path, ownerToken, { workspaceUuid: realIds[RouteKind.Workspace]! }, false);
      const guardDenied = res.status === 403 || (res.status === 404 && res.body?.message === 'Resource not found');
      if (guardDenied || res.status >= 500) blocked.push(`${route.label} -> ${res.status} ${res.body?.message ?? ''}`);
    }
    expect(checked).toBeGreaterThan(40);
    expect(blocked).toEqual([]);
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
  });
});
