<div align="center">

# Flow

**An internal-grade ClickUp / Jira clone for the Acme team.**
Full task lifecycle, drag-and-drop boards, custom workflow engine, time tracking,
auto-scheduling, HR module, and a swappable design system.

[![Stack](https://img.shields.io/badge/stack-NestJS%2011%20%C2%B7%20React%2019%20%C2%B7%20Postgres%2017-2563eb)](#-stack)
[![Tests](https://img.shields.io/badge/cypress-59%20e2e%20suites-22c55e)](./web/cypress/e2e)
[![Commits](https://img.shields.io/badge/commits-668%2B-7c3aed)](https://github.com/bassamZakaria/flow/commits/main)
[![License](https://img.shields.io/badge/license-Internal-64748b)](#)

[**Roadmap**](./ROADMAP.md) · [**Architecture**](./docs/architecture.md) · [**Deploy**](./docs/deployment/staging.md) · [**Issues**](https://github.com/bassamZakaria/flow/issues)

</div>

---

## Table of Contents

1. [What is Flow?](#-what-is-flow)
2. [Quick Start](#-quick-start)
3. [Monorepo Layout](#-monorepo-layout)
4. [Stack](#-stack)
5. [Architecture at a Glance](#-architecture-at-a-glance)
6. [Built Features](#-built-features)
   - [Custom Workflow Engine](#custom-workflow-engine)
   - [Backend — Domain](#backend--domain)
   - [Backend — Infra](#backend--infra)
   - [Frontend — Pages & Routes](#frontend--pages--routes)
   - [Frontend — Task Detail](#frontend--task-detail)
   - [Frontend — UX Primitives](#frontend--ux-primitives)
   - [Frontend — Wiring](#frontend--wiring)
7. [Configuration](#-configuration)
8. [Scripts](#-scripts)
9. [Seed data](#-seed-data)
10. [Testing](#-testing)
11. [Claude Code Agents](#-claude-code-agents)
12. [Contributing](#-contributing)

---

## ✨ What is Flow?

Flow is an opinionated, internal-grade project management tool that combines
ClickUp's breadth (Boards, Lists, Gantt, Calendar, Mind Map, Workload, Standup)
with Jira's discipline (typed dependencies, custom workflows, auto-scheduling,
release-grade audit log) — and stays opinionated about a single Postgres
dialect, a single design-system swap point, and a single workflow engine.

Originally bootstrapped from internal `reference-backend` patterns (base entities,
field decorators, exception utilities, request-correlation), Flow now stands
on its own at **~668 commits**, **28 backend modules**, **42 TypeORM
entities**, **~30 frontend pages**, and **59 Cypress E2E suites**.

> **Status:** internal production · single tenant per Workspace · Gmail-API
> mail · GitHub PR linking · Google OAuth sign-in.

---

## 🚀 Quick Start

```bash
# 1. Install JS deps (npm workspaces)
npm install

# 2. Start the local Postgres
docker compose up -d postgres
#    └─ creates `flow` (dev) and `flow_test` (tests) automatically

# 3. Boot api + web concurrently
#    – the api bootstraps its schema from entities via `synchronize` on first run
#    – production builds set DATABASE_SYNC=false and `npm run api:migration:run`
npm run dev
```

| Service | URL | Notes |
|---|---|---|
| **Web** | http://localhost:5173 | Vite dev server (HMR + React 19) |
| **API** | http://localhost:4000 | NestJS, prefix `/api/v1` |
| **Swagger** | http://localhost:4000/api/docs | Live OpenAPI reference |
| **Postgres** | `postgres://flow:flow@localhost:5432/flow` | from `docker-compose.yml` |

> **Tip:** the dev seed replays a committed snapshot of a real development
> database — **25 users, 1 workspace, 6 projects, 53 tasks and ~3,150 rows**
> across 43 tables (comments, checklists, watchers, daily plans, squads, PR
> links, time entries, vacation requests). Everyone who clones the repo gets
> byte-identical data, with the same IDs and relationships. See
> [Seed data](#-seed-data).

---

## 📦 Monorepo Layout

```
flow/
├── api/                          # NestJS 11 backend
│   ├── src/apps/                 # 28 feature modules
│   ├── src/data-service/         # 42 entities + repositories
│   ├── src/common/               # decorators, filters, interceptors
│   ├── src/database/migrations/  # hand-written QueryRunner SQL
│   └── src/environments.ts       # validated env class
├── web/                          # Vite + React 19 frontend
│   ├── src/pages/                # ~30 routed pages
│   ├── src/ui/
│   │   ├── tokens.ts             # single source of truth for design tokens
│   │   ├── atoms/                # 6 irreducible primitives
│   │   ├── primitives/           # 18 composed primitives
│   │   ├── composites/           # 96 feature-shaped views (13 domains)
│   │   └── layouts/              # AppShell, Sidebar, FeatureRoute, …
│   ├── src/core/                 # API clients, hooks, types — UI-agnostic
│   └── cypress/e2e/              # 59 E2E suites
├── docs/
│   ├── architecture.md           # technical spec
│   ├── deployment/staging.md    # staging deployment runbook
│   └── superpowers/
│       ├── specs/                # design specs + plans (per task)
│       └── meetings/             # meeting minutes (decision log)
├── docker-compose.yml            # Postgres 17 service
└── package.json                  # npm workspaces
```

---

## 🧱 Stack

### Backend

| Concern | Choice |
|---|---|
| Framework | **NestJS 11** |
| ORM | **TypeORM 0.3** + **PostgreSQL 17** (single dialect, dev → prod) |
| Validation | `class-validator` + project-specific field decorators (`@StringField`, `@UUIDField`, `@EnumField`, …) |
| Request context | `nestjs-cls` (correlation ID on every log line) |
| Errors | `ExceptionUtility` chokepoint → `{ success: false, error: { code, message } }` envelope |
| API docs | Swagger / OpenAPI at `/api/docs` |
| Mail | **Gmail API** via Workspace service account (domain-wide delegation) |
| Auth | Google OAuth (Identity Services) → JWT (HS256, ≥ 32-char secret) |
| Scheduler | `@nestjs/schedule` (reminders, recurring tasks) |
| Hardening | `helmet`, `@nestjs/throttler`, MIME/extension allowlist on uploads, DOMPurify in renderer |

### Frontend

| Concern | Choice |
|---|---|
| Build | **Vite 6** |
| UI | **React 19** + Tailwind CSS 4 |
| Server state | **TanStack Query v5** (`refetchType: 'all'` after every mutation) |
| Routing | React Router v6 |
| Drag & drop | `@dnd-kit/core` + `@dnd-kit/sortable` (lists, boards) |
| Workflow editor | `@xyflow/react` 12 + `@dagrejs/dagre` for layout |
| Rich text | Tiptap 3 (mention, table, task-list, bubble menu) |
| Forms | React Hook Form + Zod |
| Icons | Lucide (consumed only via the `Icon` atom — never imported direct) |
| Markdown | `marked` + DOMPurify in / `turndown` out |
| Floaters | `@floating-ui/dom` 1.7 |
| Virtualization | `@tanstack/react-virtual` 3 |
| PWA | `vite-plugin-pwa` (installable, offline shell, install prompt) |

### Tooling

- **npm workspaces** (`api`, `web`).
- **Concurrently** for `npm run dev`.
- **Cypress** for E2E.
- **Docker Compose** for local Postgres.
- **AWS ECS + S3/CloudFront** as the staging deploy target (api on Fargate, web on S3+CloudFront, Postgres on a shared staging Postgres).

---

## 🏗 Architecture at a Glance

### Backend module flow

```
HTTP request
   │
   ▼
[ throttler ] → [ helmet ] → [ correlation interceptor (CLS) ]
   │
   ▼
[ controller ] ──validates DTO──► [ service ] ──BaseRepository──► [ entity ]
   │                                  │                              │
   │                                  └──── ExceptionUtility          │
   ▼                                                                  ▼
[ envelope interceptor ]  ◄────────── { success, data, meta }   PostgreSQL
```

### Frontend layering (the "swap rule")

```
                                    ┌──────────────────────┐
              ┌────────────────────►│   ui/tokens.ts       │
              │                     │  (color/space/radii) │
              │                     └──────────────────────┘
              │                                ▲
   pages/  ───┤                                │
              │                                │
   core/   ───┤   ▶  composites/  ▶  primitives/  ▶  atoms/
              │      (KanbanCol,        (Button,         (Icon,
              │       FilterBar)         Dialog,          Stack,
              │                          SideSheet)       Surface)
              │                                ▲
              ▼                                │
   ui/layouts/ (AppShell, Sidebar, FeatureRoute, MobileBottomNav)
```

> **Swap rule.** To replace the visual theme or component library, only
> `ui/atoms/`, `ui/primitives/`, `ui/tokens.ts`, and `tailwind.config.ts`
> change. `core/`, `pages/`, `ui/composites/`, and `ui/layouts/` stay
> untouched. PRs that violate this layering are rejected.

---

## 🧰 Built Features

### Custom Workflow Engine

Custom, per-workspace workflows replace the original "two-phase" lifecycle.
Workflows are versioned, immutable on publish, and per-project pinnable.

| Capability | Notes |
|---|---|
| **Phases + Steps** | A version is a graph of `WorkflowPhase` containers + `WorkflowStep` nodes. |
| **Behavior kinds** | Three only: `Plain`, `Gate`, `Terminal`. (`Review` and `BounceCheckpoint` collapsed; reviews are now plain steps with bounce edges.) |
| **Connections** | Directed `WorkflowConnection` edges. `enforce_connections` on the workflow toggles strict transition mode; admins can override. |
| **Bounces** | Edge-driven (a connection marked as a backward route). Multi-bounce per step is supported; the legacy `review_round` table was dropped. |
| **Cycle counter** | Tasks track `cycle_count` for retry-style loops in the graph. |
| **Per-project version pinning** | `WorkflowAssignment` binds a project to a specific published version. |
| **Auto-migrate on publish** | Toggle on the workflow that re-routes existing in-flight tasks to the new version on publish. |
| **Editor** | Single canvas (`@xyflow/react`) with drag-to-reorder phases + steps, role/duration inputs, validation badges, mini-map. Forms-driven; canvas is the read-only viewer. |
| **Validator** | `WorkflowValidatorService` rejects unreachable steps, self-connections, and missing terminal coverage before publish. |
| **Default seed** | "Default (Web App)" workflow seeded into every fresh workspace. |
| **Migration tooling** | User-supplied step mapping when migrating in-flight tasks across version changes. |
| **Activity log** | Every transition / bounce / deploy writes to `task_status_log` with old/new step UUIDs. |

### Backend — Domain

<details open>
<summary><b>28 feature modules · click to collapse</b></summary>

| Module | Surface |
|---|---|
| `auth` | Google OAuth (Identity Services) → JWT; workspace-scoped roles (OWNER / ADMIN / MEMBER / VIEWER). |
| `workspaces` | Workspace CRUD, member roles, role permission matrix. |
| `invitations` | Email invitations; `/invite/:token` accept flow; auto-add to workspace. |
| `allowlists` | Domain-based access control per resource. |
| `permissions` | RBAC queries for the matrix UI. |
| `audit` | `AuditService` + AsyncLocalStorage interceptor; workspace-wide audit log. |
| `users` | User CRUD + capacity management. |
| `spaces` | Space → Folder → Project hierarchy; auto-create `General` space; non-empty space delete is blocked. |
| `projects` | Project CRUD; per-project workflow assignment. |
| `boards` | Default board + reorderable columns + WIP limits. |
| `tasks` | Tasks, subtasks, epics, dependencies, relationships, watchers, checklists, attachments, comments, activity log, search, trash + restore, bulk move/type/delete, expanded search across titles + keys + comments. |
| `workflows` | The custom workflow engine (see above). |
| `time-tracking` | Server-side timer (start/stop), manual entries, optional phase-scoped entries, running-timer endpoint, Tracked / My-time list columns. |
| `scheduling` | CPM-style auto-scheduler — forward + backward pass honouring dependencies, capacity, and days off; writes `planned_start`, `planned_finish`, `is_critical`. |
| `saved-views` | Per-project and per-workspace persisted view config (JSON). |
| `pull-requests` | Multi-PR linking per task (manual + GitHub webhook). |
| `notifications` | In-app inbox, unread count, real-time refresh. |
| `reminders` | Task reminders via `@nestjs/schedule`; emits `TASK_REMINDER` notifications. |
| `activity` | Activity logs + standup report entity. |
| `standup` | Workspace-scoped 5-view standup (daily, per-person, per-squad, activity feed, KPIs); CSV/Markdown exports. |
| `squads` | Squads with members; separate from workspace roles. |
| `demos` | `demo_session` + `demo_session_task`; "Conclude demo" bulk action; `/demos` history. |
| `import` | ClickUp import (CSV/JSON), idempotent upsert by `external_id`. |
| `clickup-sync` | ClickUp live sync: workspace API token, list-to-project mappings with status overrides, manual incremental sync runs, snapshot-based conflict review. |
| `feature-flags` | Read-only flag query for the frontend gate. |
| `mail` | Gmail API via Workspace service account + domain-wide delegation. SMTP fallback was dropped on 2026-05-01. |
| `hr` | Vacation requests + Google Calendar sync. |
| `integrations` | Shared OAuth + external service plumbing. |
| `health` | `/healthz` for load balancers. |

</details>

### Backend — Infra

- **`reference-backend` patterns reused** — `BaseEntity` / `BaseUuidEntity` / `BaseDeletableEntity`, `BaseRepository` mixin with CLS transactions, project field decorators, global exception filter chain.
- **Envelope-wrapped responses** — `{ success, data, meta }` / `{ success, error: { code, message } }` across **every** endpoint.
- **Request correlation** — every log line carries a `requestId` via `nestjs-cls`.
- **Swagger at `/api/docs`** — live OpenAPI reference (use this instead of a hand-kept catalog).
- **Hand-written migrations** — `QueryRunner.query` only, naming `TIMESTAMP-Description.ts`. **13 migrations** under `api/src/database/migrations/`.
- **Idempotent seed** — replays a committed snapshot: 25 users, 1 workspace, 6 projects, 53 tasks, ~3,150 rows over 43 tables. See [Seed data](#-seed-data).
- **Security baseline (2026-04)** — `helmet` (CSP, X-Frame-Options, HSTS), `@nestjs/throttler` global + auth-route stricter limit, DOMPurify in markdown, MIME + extension allowlist on uploads, `AUTH_JWT_SECRET` validated with no fallback.

### Frontend — Pages & Routes

<details>
<summary><b>~30 pages — every route in the app</b></summary>

| Route | Page | Notes |
|---|---|---|
| `/dashboard` | `DashboardPage` | 6 widgets — my tasks, overdue, priority bar, recent activity, status chart, time summary. |
| `/inbox` | `InboxPage` | Notification inbox with unread count + filters. |
| `/search` | `SearchPage` | Full-text across task titles, `PROJ-N` keys, comment bodies. |
| `/trash` | `TrashPage` | Soft-deleted tasks with restore + permanent-delete UI. |
| `/everything` | `EverythingPage` | Workspace-wide task view powered by workspace-level saved views. |
| `/workspace/:uuid[/v/:viewUuid]` | `EverythingPage` | Same view, scoped + parametrized. |
| `/spaces` | `SpacesPage` | Space → Folder → Project tree manager. |
| `/board/:projectUuid[/v/:viewUuid]` | `BoardPage` | Kanban; expandable cards with nested phase + step sub-cards; @dnd-kit drag. |
| `/list/:projectUuid[/v/:viewUuid]` | `ListPage` | Table with inline edit, sort, group-by, column visibility/resize/persistence, density toggle, j/k nav, drag-with-nesting + indent guides, Tracked / My-time columns with inline timer. |
| `/gantt/:projectUuid[/v/:viewUuid]` | `GanttPage` | Timeline with critical-path colouring (read-only; UX pass on roadmap). |
| `/calendar/:projectUuid[/v/:viewUuid]` | `CalendarPage` | Month / week / day grid with task placement. |
| `/mindmap/:projectUuid` | `MindMapPage` | Squads & dependency mindmap. |
| `/timesheets` | `TimesheetsPage` | ClickUp-style weekly timesheet + header timer. |
| `/workload` | `WorkloadPage` | Per-user capacity heatmap with drag-reassign. |
| `/standup` | `StandupPage` | 5 views; CSV/Markdown export; KPIs. |
| `/squads` | `SquadsPage` | Squad CRUD + members + per-squad capacity. |
| `/workflows` | `WorkflowsPage` | List of workflows in the workspace. |
| `/workflows/:wfUuid[/v/:versionUuid]` | `WorkflowEditorPage` | Single-canvas workflow designer. |
| `/members` | `MembersPage` | Workspace member list, invite, role change. |
| `/profile` | `ProfilePage` | User profile editor. |
| `/workspace/settings/permissions` | Permissions matrix | Role × permission grid. |
| `/workspace/settings/audit-log` | Audit log | Filterable, exportable. |
| `/workspace/settings/clickup` | ClickUp sync | Connect token, map lists, run syncs, resolve conflicts. |
| `/import` | `ImportPage` | ClickUp import upload. |
| `/demos` | `DemosPage` | Demo session history + per-task outcomes. |
| `/hr/requests` | HR requests | Vacation request submit / approve. |
| `/hr/calendar` | HR calendar | Team calendar overlay. |
| `/login` | `LoginPage` | Google OAuth entry. |
| `/invite/:token` | `AcceptInvitationPage` | Public invite redemption. |
| `*` | `NotFoundPage` | 404. |

> Routes wrapped with `<FeatureRoute flag="…">` are gated by backend feature flags
> and redirect to `/dashboard` if disabled (Gantt, Workload, Standup, Timesheets,
> Squads, HR, Import).

</details>

### Frontend — Task Detail

The task **side-sheet** is the centrepiece of the UI — every property of a task lives here.

- **Header** — title (inline edit), priority chip, dates, assignees, watchers, column.
- **Description** — Tiptap rich text with mention + table + task-list + bubble menu.
- **Lifecycle canvas** — read-only `LifecycleFlowChart` of the assigned workflow; warns on unreachable steps.
- **Phase step list** — per-phase step cards with assignee + estimate inline edit; "Go here" / "Reopen" actions; admin force-move when `enforce_connections` is on.
- **Comments** — markdown render; `@mentions` with suggestion popover; emoji reactions.
- **Activity log** — timeline of mutations with old/new values.
- **Dependencies** — predecessor / successor with type (FS/SS/FF/SF) + lag.
- **Relationships** — typed related / blocked-by / duplicate / clone links.
- **Checklists** — multiple lists per task with items.
- **Attachments** — upload + list (local `./uploads/` today; S3 on backlog).
- **Pull requests** — multi-PR linking with status auto-refresh from webhooks.
- **Header timer** — start/stop with category dropdown (workflow step or Support / Documentation).
- **Warning badges** — auto-tagged overdue / unestimated / unassigned.
- **Slippage indicator** — original vs actual date delta.
- **`doneStatus` surfaced** — post-completion stages visible (deployment → demo → docs → completed) instead of a flat "Done".

### Frontend — UX Primitives

> **6 atoms · 18 primitives · 96 composites — the whole library is in `web/src/ui/`.**

| Layer | Components |
|---|---|
| **Atoms** | `Icon`, `Stack`, `Inline`, `Surface`, `Text`, `VisuallyHidden` |
| **Primitives** | `Avatar`, `Badge`, `Button`, `Callout`, `Card`, `Checkbox`, `Chip`, `Dialog`, `EmptyState`, `Input`, `Menu`, `Pagination`, `SideSheet`, `Skeleton`, `Spinner`, `Switch`, `Textarea`, `Tooltip` |
| **Composites** | 96 files across 13 domains: `task/`, `board/`, `list/`, `views/`, `workflow/`, `dashboard/`, `standup/`, `squads/`, `hr/`, `mindmap/`, `demo/`, `settings/`, and `shared/` (command palette, rich-text editor, mention input, filter bar, error boundary, …). |
| **Layouts** | `AppShell`, `AppShellDrawer`, `Sidebar`, `WorkspaceSwitcher`, `PageHeader`, `MobileBottomNav`, `HealthBadge`, `FeatureRoute`. |

**Cross-cutting UX wins built in:**

- **Command palette (`Cmd+K`)** — keyboard-driven nav; surfaces matching tasks, comments, and pages.
- **Hotkeys** — global shortcuts (`?` for shortcuts dialog) + per-view arrow-key navigation (j/k/x).
- **Context menu** — right-click quick actions on rows and cards.
- **Bulk actions** — multi-select and apply patches; bulk move between projects, type change, delete, "Conclude demo".
- **ClickUp-style filter toolbar** — 1-click sort direction toggle, instant client-side sort via `keepPreviousData`.
- **Saved views/filters** — persisted per project and per workspace, with a tab bar + add menu + settings dialog + change banner.
- **Inline edit** — click to edit, blur/Enter saves, Escape cancels.
- **Skeletons** — every page shows skeletons during initial load — never an empty area.
- **`EmptyState`** — every list/section renders a helpful empty UI; never a blank.
- **Undo/Redo with toast** — reversible mutations.
- **CSV export** — list views.
- **Markdown rendering** — descriptions + comments (DOMPurify-sanitised).
- **Pagination + virtualization** — `Pagination` primitive at 25/page; `react-virtual` for long lists.
- **Notification inbox** — header bell + filtering.
- **Breadcrumbs** — workspace > project > view.
- **Favorites + Recents** — sidebar pins + most-recent pages.
- **High-contrast mode** + `prefers-reduced-motion` respected.
- **Code splitting** — per-route `React.lazy()` chunks.
- **PWA** — installable, manifest, install prompt, iOS instructions, mobile-first responsive.
- **Mobile** — drawer sidebar, compact top bar, bottom nav, tables → cards, calendar day-sheet, "Me mode" filter.
- **Error boundary** — per-page React error boundary that doesn't take the app down.

### Frontend — Wiring

- **One hook file per domain** in `web/src/core/hooks/` — 38 hook files (`use-tasks`, `use-lifecycle`, `use-workflows`, `use-pull-requests`, …).
- **One API client per domain** in `web/src/core/api/endpoints/` — 26 endpoint files.
- **`refetchType: 'all'` after every mutation** so the on-screen UI updates immediately.
- **Strict layering** — `core/` is UI-agnostic and never imports from `ui/`; `pages/` is the only glue layer.
- **59 Cypress E2E suites** covering the critical flows: smoke-every-route, board, list, calendar, gantt, task CRUD + detail + live updates, filters, views, members, squads, standup, workload, timesheets, HR, workflow editor + migration, command palette, context menu, attachments, notifications, login, import, feature-flag gating.

---

## ⚙️ Configuration

The api validates env on boot via the `Environment` class in
[`api/src/environments.ts`](./api/src/environments.ts). Variables fall into a
few buckets — full reference and defaults are in
[`api/.env.example`](./api/.env.example).

<details>
<summary><b>Core, database, uploads, docs</b></summary>

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | Standard Node env. |
| `PORT` | `4000` | API listen port. |
| `API_PREFIX` | `/api/v1` | Route prefix on all endpoints. |
| `LOG_LEVEL` | `info` | Winston log level. |
| `CORS_ORIGIN` | `http://localhost:5173` | CORS allowlist. |
| `DATABASE_URL` | `postgres://flow:flow@localhost:5432/flow` | Required, must start with `postgres://` or `postgresql://`. |
| `DATABASE_SYNC` | `true` (dev) | Bootstraps schema from entities. **Must be `false` in prod**, paired with `npm run api:migration:run`. |
| `DATABASE_LOGGING` | `false` | SQL query logging. |
| `DATABASE_SSL` | `false` | TLS for managed Postgres. |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | `true` | Cert validation; only set `false` for providers with non-validatable certs. |
| `SEED_ON_STARTUP` | `true` | Idempotent dev seed. Allowed in prod since 2026-05-01. |
| `UPLOAD_DIR` | `./uploads` | Local file storage. |
| `MAX_UPLOAD_MB` | `25` | Per-file upload cap. |
| `SWAGGER_ENABLED` | `true` | Toggle `/api/docs`. |
| `APP_URL` | `http://localhost:4000` | Backend public URL (used in mail). |
| `WEB_APP_URL` | `http://localhost:5173` | Frontend URL (used in mail + invites). |

</details>

<details>
<summary><b>Auth, OAuth, integrations</b></summary>

| Variable | Required when | Purpose |
|---|---|---|
| `AUTH_JWT_SECRET` | `FEATURE_AUTH_ENABLED=true` | JWT signing key, **≥ 32 chars**, no fallback. Generate: `openssl rand -base64 48`. |
| `AUTH_ALLOWED_DOMAIN` | optional | Hard email-domain allowlist for sign-in. Defaults to `acme.test` in the example. |
| `GOOGLE_CLIENT_ID` | optional | Google OAuth client; enables the sign-in button. |
| `GOOGLE_CLIENT_SECRET` | optional | Required only for Google Calendar OAuth. |
| `GOOGLE_CALENDAR_REDIRECT_URI` | optional | Google Calendar OAuth callback. |
| `OAUTH_STATE_SECRET` | when Calendar OAuth is wired | HMAC secret for OAuth `state`; ≥ 32 chars. Falls back to `AUTH_JWT_SECRET`. |
| `GITHUB_WEBHOOK_SECRET` | **production** | Signs PR webhooks; ≥ 16 chars. Without it, anyone can POST forged events. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | optional | Raw JSON key for Gmail API (domain-wide delegation). |
| `MAIL_FROM` | when mail is on | Workspace user the service account impersonates. |

</details>

<details>
<summary><b>Feature flags — all default <code>true</code>, set to <code>false</code> to hide</b></summary>

| Flag | Hides |
|---|---|
| `FEATURE_AUTH_ENABLED` | The JWT guard. **Don't disable in prod.** |
| `FEATURE_WATCHERS_ENABLED` | Watcher controls + endpoints. |
| `FEATURE_CHECKLISTS_ENABLED` | Checklists on tasks. |
| `FEATURE_ATTACHMENTS_ENABLED` | File attachments. |
| `FEATURE_GANTT_ENABLED` | Gantt page + scheduler endpoint. |
| `FEATURE_SCHEDULER_ENABLED` | Auto-scheduling background work. |
| `FEATURE_WORKLOAD_ENABLED` | Workload page. |
| `FEATURE_STANDUP_ENABLED` | Standup page. |
| `FEATURE_TIMESHEETS_ENABLED` | Timesheets page. |
| `FEATURE_SQUADS_ENABLED` | Squads page. |
| `FEATURE_HR_ENABLED` | HR module (vacations, calendar). |
| `FEATURE_IMPORT_ENABLED` | ClickUp import page. |

> Flags are read by both the api (gating endpoints) and the web (gating routes
> via `<FeatureRoute>` and the `use-feature-flags` hook). The web cache TTL is
> 5 minutes.

</details>

---

## 📜 Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start api + web concurrently (colour-coded `blue,green`). |
| `npm run api:dev` | Start only the api (NestJS watch mode). |
| `npm run web:dev` | Start only the web (Vite). |
| `npm run build` | Build both workspaces. |
| `npm test` | Run the api Jest test suite (Postgres must be up). |
| `npm run e2e` | `cypress run` over the 59 E2E suites. |
| `npm run e2e:open` | `cypress open` for interactive runs. |
| `npm run api:seed` | Re-run the idempotent dev seed. |
| `npm run api:seed:dump` | Rewrite `snapshot.json` from your local DB — see [Seed data](#-seed-data). |
| `npm run api:migration:run` | Run pending migrations (production). |
| `docker compose up -d postgres` | Start local Postgres + auto-create `flow` and `flow_test`. |
| `docker compose down -v` | Stop Postgres and **wipe** the data volume. |

---

## 🌱 Seed data

Everyone develops against **the same data**. `api/src/database/seeder/snapshot.json`
is a committed dump of a real development database — 43 tables, ~3,150 rows,
with original IDs, UUIDs and relationships preserved — replayed by
`SeederService` on any empty database.

```bash
docker compose up -d postgres   # fresh volume
npm run dev                     # SEED_ON_STARTUP=true seeds on first boot
```

The seeder is a no-op once a workspace exists, so it never clobbers local work.
To wipe and reseed deliberately, set `SEED_FORCE_RESET=true` (truncates the
snapshot's tables first) or `docker compose down -v` for a clean volume.

### Regenerating the snapshot

Shape your local database however you need, then capture it:

```bash
npm run api:seed:dump           # rewrites snapshot.json from your local DB
```

Commit the result and everyone else picks it up on their next seed. Two things
to know before you do:

- **Credentials are never dumped.** `workspace_clickup_integration`,
  `user_google_integration` and `workspace_invitation` hold live API tokens and
  OAuth refresh tokens; `dump-snapshot.ts` skips them, along with the
  time-sensitive `notification` / `reminder` / `activity_log` tables. Don't add
  them back — this file is public to everyone with repo access.
- **Empty tables are skipped**, so a table only appears in the snapshot if it
  had rows when you dumped.

To bulk-fill the satellite tables (comments, checklists, watchers, PR links,
daily plans, squads) around the core rows before dumping:

```bash
node api/scripts/seed-bulk-data.cjs --scale 1
```

It uses a fixed PRNG seed, so repeated runs generate identical data and the
snapshot diff stays reviewable.

---

## 🧪 Testing

- **Backend** — Jest, with a real Postgres at `flow_test`. Helpers wipe schema before each run via `dropSchema: true` + `synchronize: true`. **The database is never mocked** — earlier mock-based tests masked migration drift.
- **Frontend** — Cypress against the live api and a seeded Postgres. **59 E2E suites** at `web/cypress/e2e/` cover smoke routes, every page, every primary flow, and the workflow editor + migration banner.
- **Manual test catalog** — [`docs/superpowers/specs/2026-05-01-test-catalog/`](./docs/superpowers/specs/) — single-file agent-runnable catalog (3257 cases). The 2026-05-01 workflow-focused pass: **72/72 verifications, 0 defects**.

---

## 🤖 Claude Code Agents

Flow ships a set of project-scoped [Claude Code](https://docs.claude.com/en/docs/claude-code) subagents under [`.claude/agents/`](./.claude/agents). Anyone with the repo and Claude Code installed gets them automatically — no extra setup.

| Agent | When to invoke | Skills it delegates to |
|---|---|---|
| [`tester`](./.claude/agents/tester.md) | Run Jest (`api`) or Cypress (`web`) suites, triage failures, confirm green after a fix. | — |
| [`designer`](./.claude/agents/designer.md) | Review UI changes against the atoms → primitives → composites → pages layering and 1280px+ overflow rules. | — |
| [`product`](./.claude/agents/product.md) | Triage incoming feature asks against the roadmap and Flow's "internal-grade ClickUp/Jira clone" positioning. | — |
| [`client`](./.claude/agents/client.md) | Draft stakeholder updates — release notes, weekly progress, demo scripts. | — |
| [`reviewer`](./.claude/agents/reviewer.md) | Pre-merge review for NestJS conventions, frontend layering, and migration safety. | `pr-review` |
| [`security`](./.claude/agents/security.md) | Authn/authz, input validation, SQL injection, secrets, and OWASP review for anything touching auth, queries, uploads, or third-party integrations. | `pr-review` |

**Use them by name** in any prompt: _"have the reviewer check the diff"_, _"ask the security agent to look at the new upload endpoint"_, or run `/agents` to manage them interactively. Edit any file under `.claude/agents/` to tune behavior — changes are picked up next session.

> **Source of truth:** these are project-specific overrides of the generic agents in [acme-org/agent-skills](https://github.com/acme-org/agent-skills). The central versions stay project-agnostic; the copies here add Flow's exact conventions (NestJS folder layout, ExceptionUtility, three-layer frontend, 1280px+ overflow rules, etc.). Update the central repo when a change should propagate to other projects; update the local copy when it's Flow-specific.
>
> The `reviewer` and `security` agents have the `Skill` tool in their allowlist so they can invoke the [`pr-review`](https://github.com/acme-org/agent-skills/tree/main/pr-review) skill (install it once with `~/dev-projects/agent-skills/install.sh pr-review`).
>
> The rest of `.claude/` (settings, harness state, runtime worktrees) stays gitignored — only `.claude/agents/` is shared.

---

## 🤝 Contributing

- **New features start with a brainstorm.** Then write a spec under
  [`docs/superpowers/specs/`](./docs/superpowers/specs/) and an implementation
  plan. Reference both from the roadmap row.
- **PR template lives in `.github/pull_request_template.md`** — keep its sections; only fill in the body.
- **Layering rules** in [`CLAUDE.md`](./CLAUDE.md#frontend-architecture) are
  enforced in review. Composites can't import API clients (except the named
  shell-widget allowlist).
- **Roadmap PRs** — open against [`ROADMAP.md`](./ROADMAP.md). Move items
  between `Now` / `Next` / `Later` / `Shipped` in the same PR that ships the
  code (or as a standalone reprioritisation PR with a one-paragraph rationale).
- **Issues** — <https://github.com/bassamZakaria/flow/issues>.

---

<div align="center">

**See where we're going →** [**ROADMAP.md**](./ROADMAP.md)
**Read the technical spec →** [**docs/architecture.md**](./docs/architecture.md)
**Deploy →** [**docs/deployment/staging.md**](./docs/deployment/staging.md)

</div>
