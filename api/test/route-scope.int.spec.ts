/**
 * Every route, enumerated from the running app: an outsider who belongs to no workspace
 * reaching another workspace's entities must get 403 or 404 — never a 2xx, a 400 from a
 * validation pipe (which means the guard let the request through) or a 5xx.
 */
import { randomUUID } from 'crypto';
import { INestApplication, RequestMethod } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { getMetadataStorage } from 'class-validator';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { ClickupSyncModule } from '@/apps/clickup-sync/clickup-sync.module';
import { NotificationsModule } from '@/apps/notifications/notifications.module';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import {
  BODY_FIELD_KINDS,
  PATH_PARAM_KINDS,
  QUERY_FALLBACK_KINDS,
  QUERY_FIELD_KINDS,
  RouteKind,
  SKIP_WORKSPACE_SCOPE_KEY,
  USER_SCOPED_KEY,
} from '@/apps/auth/workspace-scope.guard';
import { PUBLIC_ROUTE_KEY } from '@/apps/auth/jwt-auth.guard';
import { SYSTEM_ADMIN_KEY } from '@/apps/auth/system-admin.guard';

type Route = { method: RequestMethod; path: string; exempt: boolean; skip: boolean; label: string };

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

// UUID fields in request DTOs that the guard deliberately does not treat as workspace anchors.
const REVIEWED_UUID_FIELDS: Record<string, string> = {
  userUuid: 'a user, not a workspace entity; services bind it to the caller or check membership',
  assigneeUuid: 'a user; assignment is checked against workspace membership by the service',
  assigneeUuids: 'users; same as assigneeUuid',
  ownerUuid: 'a user',
  creatorUuid: 'a user',
  createdByUuid: 'a user',
  requesterUuid: 'a user; HR is organisation-wide and binds the requester to the caller',
  deciderUuid: 'a user; HR overrides it with the caller',
  concludedByUuid: 'a user',
  authorUuid: 'a user',
  uuids: 'bulk task ids; checked per task by TasksService.assertBulkWorkspaceAccess',
  actorUuid: 'a user filter on the activity feed',
  parentUuid: 'a parent squad; SquadsService requires it in the same workspace',
  stepUuid: "nested in lifecycleSteps[]; TasksService requires it in the task's own workflow version",
  phaseUuid: 'nested in a workflow version draft; resolved only within that version',
  fromStepUuid: 'nested in a workflow version draft; resolved only within that version',
  toStepUuid: 'nested in a workflow version draft; resolved only within that version',
  uuid: 'nested phase/step/connection ids in a workflow version draft; resolved only within that version',
  ids: 'board column ids; BoardsService updates only columns of the route board',
  itemUuids: "daily plan item ids; DailyPlannerService rejects ids outside the caller's plan",
  orderedUuids: 'saved view ids; SavedViewsService reorders only views of the route project',
  taskUuids: 'task ids; WorkflowMigrationService rejects ids outside the route project',
  onlyProjectUuids: "a filter over the workflow's own impact list",
};

describe('Route scope (every route)', () => {
  let app: INestApplication;
  let outsiderToken: string;
  let routes: Route[];
  const realIds: Partial<Record<RouteKind, string>> = {};

  beforeAll(async () => {
    app = await createTestApp({ extraImports: [ClickupSyncModule, NotificationsModule, DiscoveryModule] });
    const users = app.get(UsersService);
    const owner = await users.create({ email: 'rs-owner@isolation.test', firstName: 'Own', lastName: 'Er' });
    const ws = await app.get(WorkspacesService).create({
      ownerUuid: owner.uuid,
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
    const task = await app.get(TasksService).create({
      projectUuid: project.uuid,
      title: 'Route scope task',
    } as Parameters<TasksService['create']>[0]);
    realIds[RouteKind.Workspace] = ws.uuid;
    realIds[RouteKind.Space] = spaces.items[0].uuid;
    realIds[RouteKind.Project] = project.uuid;
    realIds[RouteKind.Task] = task.uuid;

    outsiderToken = (await mintTestToken(app, 'rs-outsider@isolation.test')).token;

    const discovery = app.get(DiscoveryService);
    const reflector = app.get(Reflector);
    const scanner = new MetadataScanner();
    routes = [];
    for (const wrapper of discovery.getControllers()) {
      const instance = wrapper.instance as Record<string, unknown> | undefined;
      if (!instance) continue;
      const cls = instance.constructor;
      const base = reflector.get<string>(PATH_METADATA, cls);
      for (const name of scanner.getAllMethodNames(Object.getPrototypeOf(instance))) {
        const handler = instance[name] as () => unknown;
        const sub = reflector.get<string>(PATH_METADATA, handler);
        if (sub === undefined) continue;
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

  const segmentKind = (path: string): RouteKind | undefined => {
    const segs = path.split('/').filter(Boolean);
    const idx = segs.indexOf(':uuid');
    if (idx <= 0) return undefined;
    const map: Record<string, RouteKind> = {
      workspaces: RouteKind.Workspace,
      projects: RouteKind.Project,
      tasks: RouteKind.Task,
      spaces: RouteKind.Space,
    };
    return map[segs[idx - 1]];
  };

  const fillPath = (path: string) =>
    path.replace(/:([A-Za-z]+)/g, (_m, name: string) => {
      const kind = name === 'uuid' ? segmentKind(path) : PATH_PARAM_KINDS[name];
      return (kind && realIds[kind]) || randomUUID();
    });

  const send = (route: Route, path: string, anchors: Record<string, string>) => {
    const verb = RequestMethod[route.method].toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
    const req = request(app.getHttpServer())[verb](path).set('Authorization', `Bearer ${outsiderToken}`);
    return Object.keys(anchors).length > 0 ? req.query(anchors).send(anchors) : req;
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
      const res = await send(route, fillPath(route.path), anchors);
      if (res.status !== 403 && res.status !== 404) leaks.push(`${route.label} -> ${res.status}`);
    }
    expect(leaks).toEqual([]);
  });

  it('denies an outsider on every non-exempt route that names nothing in the body or query', async () => {
    const leaks: string[] = [];
    for (const route of routes.filter((r) => !r.exempt)) {
      const res = await send(route, fillPath(route.path), {});
      if (res.status !== 403 && res.status !== 404) leaks.push(`${route.label} -> ${res.status}`);
    }
    expect(leaks).toEqual([]);
  });

  it('knows every UUID field a request DTO accepts', () => {
    const known = new Set([
      ...Object.keys(BODY_FIELD_KINDS),
      ...Object.keys(PATH_PARAM_KINDS),
      ...Object.keys(QUERY_FIELD_KINDS),
      ...Object.keys(QUERY_FALLBACK_KINDS),
      ...Object.keys(REVIEWED_UUID_FIELDS),
    ]);
    const storage = getMetadataStorage() as unknown as {
      validationMetadatas: Map<unknown, Array<{ name?: string; propertyName: string; target: { name?: string } }>>;
    };
    const unknown = new Set<string>();
    for (const metas of storage.validationMetadatas.values()) {
      for (const m of metas) {
        if (m.name === 'isUuid' && !known.has(m.propertyName)) unknown.add(`${m.target.name}.${m.propertyName}`);
      }
    }
    expect([...unknown].sort()).toEqual([]);
  });
});
