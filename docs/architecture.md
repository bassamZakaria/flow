# Flow - Architecture

How Flow is put together: a NestJS API, a React SPA and PostgreSQL, built around a
versioned custom workflow engine. For the lifecycle editor UI see
[lifecycle-editor.md](./lifecycle-editor.md). For exact request and response shapes use the
Swagger UI at `/api/docs` (enabled in development, forbidden in production).

---

## 1. Monorepo

Top level: `api/` (NestJS), `web/` (Vite and React), `mcp/` (MCP server), `docs/`, `infra/postgres/init/`
(creates the `flow` and `flow_test` databases), `docker-compose.yml` (Postgres 16) and
the npm-workspaces `package.json`.

- Package manager: npm workspaces (Node 20+).
- Database: PostgreSQL only. `DATABASE_URL` is validated at boot.
- Deployment: `api/Dockerfile` builds the API image; its start command runs
  `migration:run:prod` and then `node dist/main.js`. The web build is a static SPA
  (`npm run start -w web` serves `dist/` with `serve`).

## 2. Tech stack

| Layer | Choice |
|---|---|
| API framework | NestJS 11, Express |
| ORM | TypeORM 0.3, PostgreSQL (`pg`), snake_case naming strategy |
| Validation | class-validator and class-transformer behind a global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) |
| Request context | nestjs-cls (correlation id) |
| API docs | Swagger/OpenAPI |
| Hardening | helmet, CORS allow-list, 1 MB JSON body limit, JWT auth |
| Scheduled jobs | `@nestjs/schedule` |
| Web build | Vite 6, TypeScript |
| UI | React 18, Tailwind CSS 3, in-house atoms/primitives, Lucide icons |
| Server state | TanStack Query v5 (optimistic updates in `use-tasks`, `use-lifecycle`) |
| Client state | React Context (auth, theme, undo, toast, confirm dialogs) |
| Routing | React Router 6 |
| Drag and drop | dnd-kit (board, focus list, PR dashboard) |
| Rich text | Tiptap |
| Mind map | `@xyflow/react` with dagre layout (task mind map only) |
| Large lists | `@tanstack/react-virtual` (task feed) |
| Tests | Jest and supertest (API), Vitest and Testing Library, Cypress (web) |

---

## 3. Backend

### 3.1 Layout

`api/src/` holds `main.ts` (helmet, CORS, Swagger, optional seed), `app.module.ts` (module
list plus the global pipe, filter, interceptors and guards), `environments.ts` (typed env,
section 9), `config/` (TypeORM, CLS, naming strategy), `common/` (decorators, DTOs,
enums, filter, interceptor, `ExceptionUtility`), `data-service/entities/` (all entities,
grouped by domain), `apps/` (one folder per feature module) and `database/`
(`migrations/` and `seeder/`).

Entities extend one of three bases in `data-service/entities/`: `BaseEntity` (serial
integer id, `createdAt`, `updatedAt`), `BaseUuidEntity` (adds a public `uuid`) and
`BaseDeletableEntity` (adds `deletedAt` soft delete). Routes address rows by `uuid`; the
integer id stays internal.

### 3.2 Feature modules (`api/src/apps/`)

| Module | Responsibility |
|---|---|
| `auth` | Google sign-in, demo login, JWT, `JwtAuthGuard`, `WorkspaceScopeGuard`, `SystemAdminGuard` |
| `users`, `workspaces`, `invitations`, `allowlists` | Accounts, workspaces and members, email invitations, domain allow-lists |
| `permissions` | Per-workspace role-to-permission matrix (`role_permission`) |
| `audit` | `AuditInterceptor` and audit log queries |
| `spaces`, `projects`, `boards` | Space, folder and project hierarchy, boards and columns |
| `tasks` | Tasks, comments, attachments, checklists, relationships, dependencies, watchers, lifecycle endpoints |
| `workflows` | Workflows, versions, project assignment, version migration, default workflow seed |
| `time-tracking` | Server-side timer, manual entries, time reports |
| `activity`, `notifications`, `reminders` | Activity log, in-app notifications, reminders (cron every minute) |
| `standup`, `reports`, `saved-views` | Standup reports, report definitions, saved views |
| `daily-planner` | Per-user daily plan, cron at 05:00 (seed) and 20:00 (roll-up) on weekdays |
| `squads`, `hr`, `demos`, `pull-requests` | Squads, vacation requests, demo sessions, GitHub PR links and webhook |
| `clickup-sync` | Optional ClickUp API sync (section 7) |
| `scheduling` | Auto-planner (currently a stub, section 10) |
| `mail`, `health` | Gmail API mailer (optional), `GET /health` |

Each module is `controller -> service -> TypeORM repositories/entities`. Cross-module use
goes through exported services.

### 3.3 Request pipeline

1. `JwtAuthGuard` authenticates the bearer token (routes marked `@Public()` are skipped).
2. `WorkspaceScopeGuard` resolves the workspace that owns the addressed project, task,
   board and so on, and enforces membership. Handlers declare `@MinRole(...)`; the default
   is Viewer for GET and Member for writes. `@RequirePermission(...)` checks the
   permission matrix for finer rules.
3. `SystemAdminGuard` protects platform-admin routes.
4. The global `ValidationPipe` validates DTOs.
5. `AuditInterceptor` records audited actions; `ResponseInterceptor` wraps the result.
6. Any thrown error goes through `GlobalExceptionFilter`.

Roles are `OWNER > ADMIN > MEMBER > VIEWER`. Owner and Admin have every permission;
Member and Viewer defaults live in `permissions/permission-defaults.ts` and can be changed
per workspace.

### 3.4 Conventions

DTOs use the field decorators in `common/decorators/field.decorators.ts` (`StringField`,
`EnumField`, `UUIDField`, ...), errors are thrown through `ExceptionUtility`, and closed
value sets are string enums in `common/enums/`.

---

## 4. Workflow engine

Every project is bound to a workflow version. Tasks do not have a fixed status enum;
they walk the steps of that version.

### 4.1 Definition model

```
Workflow 1--M WorkflowVersion 1--M WorkflowPhase 1--M WorkflowStep
                    |                                      ^
                    +--M WorkflowConnection (from step -> to step)

Project 1--1 WorkflowAssignment --> Workflow + pinned WorkflowVersion
```

| Entity (table) | Key fields |
|---|---|
| `Workflow` (`workflow`) | `workspaceId`, `name`, `status` (ACTIVE/INACTIVE), `isSystem`, `enforceConnections`, `autoMigrateOnPublish`, `currentVersionId`, soft delete |
| `WorkflowVersion` (`workflow_version`) | `versionNumber`, `status` (DRAFT/PUBLISHED/ARCHIVED), `publishedAt`, `publishedById`, `notes` |
| `WorkflowPhase` (`workflow_phase`) | `name`, `color`, `position` |
| `WorkflowStep` (`workflow_step`) | `workflowPhaseId`, `name`, `behaviorKind`, `position`, `config` (jsonb) |
| `WorkflowConnection` (`workflow_connection`) | `fromStepId`, `toStepId`, optional `label`; unique per (version, from, to) |
| `WorkflowAssignment` (`workflow_assignment`) | one row per project: `workflowId`, `workflowVersionId` |

Step behaviors (`WorkflowStepBehavior`; the editor labels them Step, Gate and Final):

| Behavior | Effect when a task enters the step |
|---|---|
| `PLAIN` | None. The task waits in `TODO` until someone starts it. |
| `GATE` | A hand-off or queue step. If the gate has no incoming and no outgoing connections it is a pure pass-through and the engine advances to the next step in order (up to 50 hops). A gate that is wired to other steps is a decision point and the task stays. |
| `TERMINAL` | The step is marked `DONE` immediately, the task's `overallStatus` becomes `DONE` and a `DEPLOYED` activity is logged. |

Step order is global: phases by `position`, then steps by `position` inside the phase.

### 4.2 Version lifecycle

- A workspace gets a system workflow ("Default (Web App)") when it is created. It has four
  phases (Design, Development, Demo, Done) and 17 steps, with `Pending ...` gates in front
  of each work step, loop-back connections for re-review and a single Terminal step
  ("Deployed"). System workflows cannot be deleted.
- `POST workflows/:uuid/versions` creates a DRAFT (cloned from the current version when one
  exists). Only one draft is returned per workflow unless a clone source is passed.
- Drafts are edited with a bulk upsert of phases, steps and connections. Only DRAFT
  versions are editable.
- `GET workflow-versions/:uuid/validate` and publish run the validator. Errors:
  no steps, no Terminal step, more than one Terminal step, self-connection, dangling
  connection, empty phase.
- Publish archives the previously published version, marks the draft PUBLISHED and sets
  `workflow.currentVersionId`. The currently published version cannot be archived.
- A project is assigned a PUBLISHED version. It keeps that pin until it is migrated or
  reassigned. A project with workflow-bound tasks cannot be unassigned.

### 4.3 Task runtime

`TaskLifecycleService` (`api/src/apps/tasks/task-lifecycle.service.ts`) drives tasks.

| Entity (table) | Role |
|---|---|
| `Task` (`task`) | `type` (EPIC/TASK/BUG), `overallStatus` (TODO/ACTIVE/DONE/CANCELLED), `workflowVersionId`, `currentStepId`, `currentPhaseId`, `cycleCount`, `currentDevAttempt`, `deployedVersion`, `deployedAt` |
| `TaskLifecycleStep` (`task_lifecycle_step`) | One row per workflow step per task: `status` (TODO/ACTIVE/DONE/SKIPPED), `attemptNumber`, `assigneeIds`, `estimatedMinutes`, `timeSpentMinutes`, `enteredAt`, `completedAt` |
| `TaskStatusLog` (`task_status_log`) | One row per transition: from step, to step, actor (nullable), time |

Flow:

1. **Create.** `initializeLifecycle` finds the project's assignment (falling back to the
   workspace's system workflow), creates a `TaskLifecycleStep` row for every step and puts
   the task on the first step in order, in `TODO`. Epics get no lifecycle rows.
2. **Start.** `POST lifecycle-steps/:uuid/start` moves the current step from `TODO` to
   `ACTIVE` and resets `enteredAt`. Only the current step can be started.
3. **Transition.** `POST tasks/:uuid/lifecycle/transition` with a target step:
   - The current step is marked `DONE`; time spent accrues only if it was `ACTIVE`.
   - The target lands in `TODO`. If its position is not after the current step it is a
     loop-back: `completedAt` is cleared, the step's `attemptNumber` increments and
     `task.cycleCount` increments.
   - A `task_status_log` row and a `LIFECYCLE_TRANSITION` activity are written, then the
     target's behavior runs (section 4.1) and assignees are synced from the steps.
4. **Deploy.** `POST tasks/:uuid/lifecycle/deploy` records `deployedVersion` and
   `deployedAt` and transitions to the workflow's Terminal step.

Reachability rules:

- The next step in global order is always allowed.
- Explicit connections add extra moves (skip ahead, loop back, branch).
- Connections are enforced only when `workflow.enforceConnections` is on. Then a move to
  an unreachable step is rejected with 403, unless the request sets `override: true` (needs the `workflows.manage` permission, otherwise 403),
  which is logged as `LIFECYCLE_TRANSITION_OVERRIDE`. With the flag off, any step is a
  valid target and connections are informational.

Epics have no lifecycle. Their `overallStatus` is derived from their children: all done
gives DONE, any active or done child gives ACTIVE, otherwise TODO.

### 4.4 Migrating in-flight tasks

Publishing a new version does not touch existing tasks. Migration is explicit (or
automatic when `autoMigrateOnPublish` is set):

- Previews (`tasks/:uuid/migration-preview`, `projects/:uuid/migration-preview`,
  `workflows/:uuid/migration-impact`) diff the task's version against the target into
  added, removed, renamed and kept steps, and list removed steps that still hold
  in-flight tasks.
- Migrating rebuilds the task's lifecycle rows against the target version, carrying over
  status, attempt number, assignees, estimates and time spent for surviving steps. If the
  task's current step was removed, the caller must supply a mapping to a surviving step;
  the move is written to `task_status_log`.
- Task, project and workflow-wide variants exist; the workflow-wide one applies one
  global step mapping to every assigned project.

---

## 5. Data model

Core relationships (workflow tables are in section 4):

```
User 1--M WorkspaceMember M--1 Workspace
Workspace 1--M Space 1--M Folder (optional) 1--M Project
Workspace 1--M Squad 1--M SquadMember M--1 User
Project 1--M Board 1--M BoardColumn          (4 default columns on project create)
Project 1--M Task M--1 BoardColumn
Task 1--M Task (parent / subtask, epics)
Task 1--M TaskLifecycleStep, TaskStatusLog
Task: assigneeId (primary) and allAssigneeIds (all assignees, comma-separated ids)
Task 1--M TaskDependency, TaskRelationship, TaskWatcher
Task 1--M TaskChecklist 1--M ChecklistItem
Task 1--M TaskComment, TaskAttachment, TaskPullRequest, TimeEntry
Workspace 1--M RolePermission, ResourceAllowlistDomain, WorkspaceInvitation
```

Other tables, by area: identity and access (`user`, `user_capacity`, `workspace_member`,
`workspace_invitation`, `role_permission`, `resource_allowlist_domain`, `audit_log`);
structure (`space`, `folder`, `project`, `project_list`, `board`, `board_column`,
`saved_view`, `squad`, `squad_member`); time and planning (`time_entry`, `daily_plan*`,
`reminder`, `vacation_request`); reporting (`activity_log`, `standup_report`,
`saved_report`, `notification`, `demo_session*`); ClickUp sync (`workspace_clickup_integration`,
`clickup_list_mapping`, `clickup_sync_state`, `clickup_sync_run`, `clickup_sync_conflict`).

Notes:

- `task_dependency.dependencyType` is one of FINISH_TO_START, START_TO_START,
  FINISH_TO_FINISH, START_TO_FINISH.
- `time_entry` rows with `end_time IS NULL` are running timers. Entries can be tied to a
  lifecycle step through `lifecycleStepKey`.
- Synced rows carry `externalSource` and `externalId` (tasks, comments, time entries).
- The schema is evolved with hand-written migrations in `api/src/database/migrations/`
  (`<timestamp>-<Description>.ts`, plain `QueryRunner.query`). Use the `migration:*`
  scripts in `api/package.json`.

---

## 6. Response envelope and errors

Every response goes through `ResponseInterceptor` / `GlobalExceptionFilter`.

```ts
// success
{ success: true, data: T, meta?: { page?, pageSize?, total? } }

// error
{ success: false, error: { code: ErrorCode, message: string, details?: unknown } }
```

`ErrorCode`: `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403),
`NOT_FOUND` (404), `CONFLICT` (409), `UNPROCESSABLE` (422), `RATE_LIMITED` (429),
`INTERNAL` (500). Unmapped 4xx statuses fall back to `VALIDATION_ERROR`.

| Thrown | HTTP | Code |
|---|---|---|
| `HttpException` (validation pipe, `ExceptionUtility`, guards) | its own status | mapped from status; `details` carries the response body message |
| TypeORM `EntityNotFoundError` | 404 | `NOT_FOUND` |
| TypeORM `QueryFailedError`, unique violation | 409 | `CONFLICT` |
| TypeORM `QueryFailedError`, other | 500 | `INTERNAL` ("Database error") |
| Anything else | 500 | `INTERNAL` (message scrubbed in production) |

5xx are logged with stack; 4xx as warnings. Both carry the nestjs-cls correlation id.
`RATE_LIMITED` is defined, but the API has no rate-limiting middleware.

List endpoints that take `PaginationDto` accept `page` (default 1), `pageSize`
(default 25, max 200), `sort` and `order`.

---

## 7. ClickUp sync (optional)

`apps/clickup-sync` is a pull-based sync from the ClickUp API v2 into Flow. It is
Owner-only, configured under Workspace settings, and off until a workspace saves an
integration. There is no file import.

- **Integration**: one `workspace_clickup_integration` per workspace (API token, team id,
  `lastSyncAt`, `authError`). A 401 from ClickUp sets `authError` and blocks runs until the
  integration is reconnected.
- **Mappings**: each ClickUp list is mapped to a Flow project (`clickup_list_mapping`) with
  optional per-list status overrides to `TaskOverallStatus`.
- **Runs**: `POST workspaces/:uuid/clickup-sync/runs` starts a run (one at a time per
  integration, otherwise 409). A run fetches tasks updated since `lastSyncAt`, provisions
  users for ClickUp people by email, then creates or updates tasks keyed by
  (`externalSource = 'clickup'`, `externalId`), links parent/child tasks, and syncs
  comments and time entries. Counts and errors land in `clickup_sync_run.stats`.
  Tasks that parent other synced tasks become EPICs; names containing "bug" become BUGs.
- **Conflicts**: `clickup_sync_state` stores a snapshot (title, description, status,
  priority, dates, assignee email, estimate) of the last synced state. On each run:
  - only ClickUp changed: Flow is updated;
  - only Flow changed, or nothing changed: skipped;
  - both changed: an OPEN `clickup_sync_conflict` is recorded with field diffs and nothing
    is overwritten. An Owner resolves it as `KEPT_FLOW` or `TOOK_CLICKUP`.
- **Deletes**: tasks that vanished from the ClickUp list are set to CANCELLED (unless they
  have an open conflict). A task soft-deleted in Flow but still live in ClickUp is
  restored.

The sync only runs when an Owner triggers it. There is no scheduler for it.

---

## 7a. Agents and MCP

- **Agent accounts.** `POST /workspaces/:uuid/agents` (Admin+) creates a `user` with
  `is_agent = true`, a Member `workspace_member` row and an `api_key` row. The key
  (`flow_ak_` + 32 random bytes) is returned once; only its SHA-256 hash is stored.
  Admins can issue more keys (`POST …/agents/:agentUuid/keys`) and revoke them
  (`DELETE …/keys/:keyUuid`).
- **Auth.** `JwtAuthGuard` treats bearer tokens with the `flow_ak_` prefix as API keys,
  looks up the hash among non-revoked keys and sets `req.user` to the agent plus the key's
  workspace. `WorkspaceScopeGuard` accepts keys only on handlers marked `@AgentKeyAllowed()`
  (the routes the MCP tools call, plus `GET /auth/me`, which returns the key's workspace) and
  only when the resolved workspace is the key's own; `SystemAdminGuard` refuses keys
  outright; agents cannot be added or invited to other workspaces. Inside its workspace the
  agent has normal Member rights.
- **MCP server.** `mcp/` is a stdio server on the official TypeScript SDK. Every tool calls
  the REST API with the agent's key; nothing talks to the database directly. See
  [mcp.md](mcp.md) for tools and setup.

## 8. Frontend

Business logic is separated from presentation so the visual layer can be swapped.

```
web/src/
├── main.tsx, App.tsx          # providers and routes
├── core/                      # never imports from ui/
│   ├── api/                   # fetch wrapper (client.ts) + endpoints/<domain>.api.ts
│   ├── hooks/                 # one hook file per domain (use-tasks, use-lifecycle, ...)
│   ├── types/, utils/
│   └── toast/, dialogs/       # context-based toast and confirm dialogs
├── ui/
│   ├── tokens.ts              # design tokens
│   ├── atoms/                 # Icon, Text, Stack, Surface, VisuallyHidden
│   ├── primitives/            # Button, Input, Dialog, SideSheet, Menu, Badge, ...
│   ├── composites/            # board, feed, task, workflow, reports, focus, hr, ...
│   ├── layouts/               # AppShell, Sidebar, PageHeader, WorkspaceSwitcher, ...
│   ├── members/, settings/    # domain views used by a single page
└── pages/                     # route components; glue between core and ui
```

Dependency direction: `pages -> ui/composites -> ui/primitives -> ui/atoms + tokens`;
`core/` has no dependency on `ui/`. A small allow-list of shell widgets (header timer,
notification inbox, task detail panel, workflow migration dialogs) may call `core/hooks`
directly; the rest of the composites receive data through props.

The API client unwraps the envelope and throws `ApiError` (`code`, `status`, `details`).
Mutations invalidate affected queries; board moves and lifecycle changes update the cache
optimistically and roll back on error.

### Routes

Defined in `App.tsx`; `/` redirects to `/focus`. Project views live at
`/board|list|gantt|calendar|mindmap/:projectUuid` (board, list, Gantt and calendar also
accept `/v/:viewUuid` for saved views). Workspace-level pages include `/dashboard`, `/inbox`,
`/search`, `/trash`, `/everything`, `/spaces`, `/timesheets`, `/workload`, `/standup`,
`/reports`, `/demos`, `/pull-requests`, `/squads`, `/members`, `/hr/*` and
`/workspace/settings/{permissions,audit-log,clickup}`. Workflows are at `/workflows` and
`/workflows/:workflowUuid[/v/:versionUuid]`; `/invite/:token` works signed out.

---

## 9. Environment

See `api/.env.example`, `api/.env.production.example`, `web/.env.example` and
`web/.env.production.example`. `api/src/environments.ts` validates the variables at boot
with class-validator and fails fast. In production it also refuses
`SWAGGER_ENABLED=true`, `WEBHOOKS_ALLOW_UNSIGNED=true`, `AUTH_DEMO_LOGIN=true`,
`SEED_ON_STARTUP=true` and the development JWT secret, and requires `AUTH_JWT_SECRET` of
at least 32 characters. Startup also fails in production if `CORS_ORIGIN` has no
`http(s)://` origin, and Google sign-in requires `AUTH_ALLOWED_DOMAIN`.

Google sign-in, Gmail mail delivery, the GitHub webhook and ClickUp sync are all optional.

---

## 10. Key technical decisions

### Kanban position

`task.position` is a `float`. New tasks are appended at `MAX(position) + 1000` (or `1000`
in an empty column). A move sends `beforeUuid` and/or `afterUuid` and the server computes
the position in `tasks/utils/fractional-position.ts`: midpoint between neighbours,
`first - 1000` at the top, `last + 1000` at the bottom. One move is one `UPDATE`. The file
also contains `needsRebalance` and `rebalanceSequence` helpers, but nothing in the service
calls them yet, so a column is never renumbered automatically.

### Task numbers

`project.task_sequence` starts at 0. Task creation runs, in the same transaction:

```sql
UPDATE project SET task_sequence = task_sequence + 1 WHERE id = $1 RETURNING task_sequence;
```

The returned value is `task.task_number`; the row lock prevents races. Numbers are never
reused: permanent deletion requires the task to be soft-deleted first, and the sequence
never decrements. Display form is `${project.key}-${task.taskNumber}`.

### Other decisions

- **Time tracking**: the timer lives on the server (`time_entry.end_time IS NULL`); the
  client only ticks the display. Manual entries are supported.
- **Attachments**: Multer to local disk under `UPLOAD_DIR` (default `./uploads`), with a
  MIME/extension allow-list and `MAX_UPLOAD_MB`. Not backed by object storage.
- **Search**: SQL `LIKE` matching on task titles and descriptions, project names and keys, and comments. No full-text index.
- **Real time**: none (no WebSocket or SSE). The UI relies on query refetching and
  optimistic updates.
- **Scheduled jobs**: the daily planner and reminders use `@nestjs/schedule`. The daily
  planner takes a Postgres advisory lock so multiple API replicas do not double-run.
- **Scheduling / Gantt (stub)**: `POST projects/:uuid/scheduling/run` returns
  `{ scheduled: 0 }` and `GET projects/:uuid/scheduling/gantt` returns `{ items: [] }`.
  The earlier planner targeted the replaced two-phase model and has not been ported to
  lifecycle steps. `task_dependency` and `user_capacity` are stored and ready as inputs.

---

## 11. Seed data

`npm run db:seed` runs `SeederService.run()` (`api/src/database/seeder/`). It builds a
fictional "Acme" workspace through the regular services, so the default workflow, boards,
memberships and lifecycle rows match what the UI creates: 6 users (`alex@example.com` is
owner and platform admin), 2 spaces, 3 projects, a squad, and 37 tasks placed on
lifecycle steps and board columns, with comments and time entries. It skips itself when the database already
has users or workspaces (including soft-deleted ones), and if it fails partway it truncates
what it created, so a rerun starts clean; `npm run db:reset` recreates the database volume, migrates and
reseeds.

`SEED_ON_STARTUP=true` seeds on boot in development; production refuses it. With
`AUTH_DEMO_LOGIN=true` the login page offers one-click sign-in as any seeded user.

---

## 12. Testing

| Layer | Tool | Where |
|---|---|---|
| API unit | Jest | `*.spec.ts` next to the code in `api/src` (lifecycle service, workflow validator, fractional position, reports, demos, ...) |
| API integration | Jest, supertest, real Postgres | `api/test/*.int.spec.ts` (and a few `*.unit.spec.ts`) |
| Web unit and component | Vitest, Testing Library, jsdom | `web/src/**/*.test.ts(x)` |
| Web end-to-end | Cypress | `web/cypress/e2e` |

Integration tests connect to a real Postgres database (default
`postgres://flow:flow@localhost:5432/flow_test`) and never mock the database. The helper
refuses any database whose name does not end in `_test`, then runs with
`synchronize: true` and `dropSchema: true` so each suite starts clean. Run them serially
(`npm test -w api` uses `jest --runInBand`). Start Postgres with `npm run db:up`.

Engine coverage: `task-lifecycle.service.spec.ts`, `workflows-controller.int.spec.ts`,
`workflow-migration-mapping.int.spec.ts`, `tasks-lifecycle-assignee-fanout.int.spec.ts`,
`workspace-isolation.int.spec.ts` and `clickup-sync.int.spec.ts`.
