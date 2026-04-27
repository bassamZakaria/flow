# Flow

Internal project management tool — a ClickUp/Jira clone built for our team. Full task lifecycle with Design + Development phases, Kanban boards, time tracking, and auto-scheduling.

Architecture and technical spec: [docs/architecture.md](./docs/architecture.md).

---

## Quick Start

```bash
# 1. Install JS deps
npm install

# 2. Start the local Postgres (required — SQLite is no longer supported)
docker compose up -d postgres

# 3. Start both api + web concurrently. The api will bootstrap its schema from
#    entities on first boot via TypeORM `synchronize`; production builds must
#    set DATABASE_SYNC=false and run `npm run api:migration:run` instead.
npm run dev

# Or individually:
npm run api:dev    # http://localhost:4000 (Swagger at /api/docs)
npm run web:dev    # http://localhost:5173
```

Tests connect to a real Postgres at `flow_test` (created automatically by the
docker init script). Run them with `docker compose up -d postgres` running.

## Monorepo Layout

```
flow/
├── api/                   # NestJS backend
├── web/                   # Vite + React frontend
├── docs/
│   ├── architecture.md    # Technical spec
│   └── superpowers/       # Design specs + implementation plans
└── package.json           # npm workspaces
```

## Stack

- **Backend:** NestJS 11 + TypeORM + PostgreSQL (single dialect, dev → prod). SQLite is no longer supported.
- **Frontend:** Vite + React 19 + Tailwind + TanStack Query
- **Package manager:** npm workspaces
- **Deploy target:** Railway

The frontend follows a **swappable design-system** rule: business logic and pages
import only from `web/src/ui/atoms/` and `web/src/ui/primitives/`. Replacing the
contents of those two folders is the only thing required to switch to a different
component library (shadcn, radix, headlessui, …). See
[CLAUDE.md](./CLAUDE.md#frontend-architecture) for the full ruleset.

Features can be disabled per deploy via `FEATURE_*_ENABLED` env vars — see [api/.env.example](./api/.env.example) for the full catalogue. Defaults: all on.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start api + web concurrently |
| `npm run api:dev` | Start only the API |
| `npm run web:dev` | Start only the web app |
| `npm run api:seed` | Load dev seed data |
| `npm run api:migration:run` | Run pending migrations |
| `docker compose up -d postgres` | Start local Postgres (required) |
| `docker compose down -v` | Stop Postgres and wipe its data volume |
| `npm run build` | Build both workspaces |
| `npm test` | Run api test suite |

---

## Built Features

### Backend — Domain

- **Task lifecycle (Design + Development phases)** — each task auto-creates both phases with per-status steps; phases run independently with forward/backward transitions.
- **Review rounds** — created on entering review states; tracks reviewer, feedback, and round number; `CHANGES_REQUESTED` reverts the phase, re-review creates round N+1.
- **Phase step assignments + estimates** — per-step assignee + estimated/actual minutes; rolls up to the phase and task totals.
- **Task dependencies** — predecessor/successor edges with type (FS/SS/FF/SF) and lag; powers auto-scheduling and critical-path.
- **Task relationships** — typed related/blocked-by/duplicate/clone links between tasks (separate from scheduling dependencies); bulk Type/Delete supported.
- **Space > Folder > Project hierarchy** — workspace-scoped tree for organising projects. Every workspace auto-creates a default `"General"` space; every project must belong to a space; deleting a non-empty space is blocked.
- **Boards + columns + reorder** — default board auto-created per project; column positions are reorderable; WIP limits supported.
- **Kanban fractional indexing** — single-row `UPDATE` per drag; background rebalance on convergence.
- **Auto task numbering** — per-project `PROJ-N` sequence, row-locked, never reused.
- **Watchers, checklists, comments, attachments, activity log** — full task side-panel data model.
- **Time tracking** — start/stop server-side timer, manual entries, optional phase-scoped entries, running-timer endpoint.
- **Standup reports** — workspace-scoped summary entity powering the 5-view standup page.
- **Expanded search** — searches task titles, keys (`PROJ-N`), and comment bodies.
- **Trash / soft-delete + restore** — deleted tasks go to trash; restore or permanent-delete endpoints.
- **Workspace-level saved views** — views that span all projects in a workspace (powers the Everything page).
- **Bulk operations** — bulk move between projects, bulk type change, bulk delete.
- **Squads / team management** — squads with members, separate from workspace roles.
- **Saved views / filters** — per-project and per-workspace saved filter state.
- **Auto-scheduling** — CPM-style forward/backward pass honouring dependencies, per-user capacity, and days off; writes `planned_start`, `planned_finish`, `is_critical`.
- **ClickUp import (idempotent)** — CSV/JSON upload; upsert by `external_id`; re-importable without duplication.
- **Activity logging on mutations** — status transitions, estimate/date changes, assignments tracked with old/new value.
- **Estimate + date slippage tracking** — original vs actual dates captured; slippage surfaced in the UI.
- **Computed task status** — `overall_status` derived (TODO / ACTIVE / DONE / CANCELLED); `done_status` covers post-both-phases stages (deployment → demo → docs → completed).
- **Convert task to epic** — endpoint to promote a task into an epic container.
- **Authentication** — Google OAuth + JWT, login page, workspace-scoped roles (OWNER / ADMIN / MEMBER / VIEWER).
- **Feature flags** — backend flag module.

### Backend — Infra

- **reference-backend patterns reused** — base entities, BaseRepository mixin with CLS transactions, field decorators, global exception filter chain.
- **Request correlation via nestjs-cls** — every log entry carries a request ID.
- **Envelope-wrapped responses** — `{ success, data, meta }` / `{ success, error: { code, message } }` across all endpoints.
- **Swagger at `/api/docs`** — live API reference (use this instead of a hand-kept endpoint catalog).
- **Seed data** — idempotent seed with 3 users, 1 workspace, 1 project, 8 tasks spread across lifecycle states, running timer for a dev user.

### Frontend — Views & Pages

- **Dashboard** — 6 analytics widgets (my tasks, overdue, priority bar, recent activity, status chart, time summary).
- **Projects page** — project listing + management.
- **Kanban board** — expandable task cards showing nested phase + step sub-cards; @dnd-kit drag.
- **List view** — table with inline editing, sort, group-by, column visibility, column resize + persistence, compact/comfortable density, arrow-key navigation, @dnd-kit drag with nested subtasks and indent guides.
- **Gantt chart** — post-scheduler timeline with critical path colouring (needs UX work — see Upcoming).
- **Calendar view** — tasks on a month/week calendar.
- **Timesheets** — time tracking interface with timer + manual entries.
- **Workload view** — per-user capacity across a date range.
- **Standup page** — 5-view redesign (daily, per-person, per-squad, activity feed, KPIs) with CSV/Markdown exports.
- **Everything page** — workspace-wide task view using workspace-level saved views.
- **Search page** — `/search` full-text search across tasks, keys, and comments.
- **Trash page** — `/trash` soft-deleted tasks with restore + permanent-delete UI.
- **Squads page** — team/squad management.
- **Members page** — workspace members add/remove/role UI.
- **Profile page** — user profile editor.
- **Import page** — ClickUp import upload.
- **Login page** — Google OAuth entry.
- **HR calendar + requests pages** — placeholders for the upcoming HR module.

### Frontend — Task Detail

- **Task side panel** — full-detail edit: title, description, priority, dates, assignees, watchers, column.
- **Phase step list** — per-phase step sub-cards with assignee + estimate inline edit.
- **Comments** — markdown rendering, @mentions with suggestion popover, emoji reactions.
- **Activity log** — timeline of mutations with old/new values.
- **Dependencies section** — add/remove predecessor/successor links with dependency type + lag.
- **Relationships section** — related/blocked-by links.
- **Checklists** — multiple checklists per task with items.
- **Attachments** — upload + list.
- **Timer on task header** — start/stop with category dropdown (lifecycle step or Support/Documentation).
- **Warning badges** — auto-tagged overdue / unestimated / unassigned.
- **Phase step badge on cards and rows** — current lifecycle step surfaced at a glance.
- **`doneStatus` surfaced in UI** — post-completion stages visible (not just "Done").
- **Slippage indicator** — original vs actual date delta.

### Frontend — UX Primitives

- **Error boundaries** — per-page React error boundary.
- **Skeleton loading screens** — per-section loading placeholders.
- **Request debouncing (300ms)** — search/filter inputs debounced.
- **Pagination (25/page)** — reusable pagination component.
- **List virtualization / load more** — for long task lists.
- **Command palette (Cmd+K)** — keyboard-driven nav.
- **Hotkeys** — global keyboard shortcuts + per-view arrow-key nav.
- **Context menu (right-click)** — quick actions on rows and cards.
- **Bulk actions (multi-select)** — select multiple tasks and apply a patch, change type, bulk move between projects, or bulk delete.
- **ClickUp-style filter toolbar** — polished filter bar with 1-click sort direction toggle and instant client-side sort.
- **Command palette with comment hits** — Cmd+K surfaces matching comments alongside tasks.
- **Breadcrumbs** — workspace > project > view trail.
- **Favorites + Recents in sidebar** — starred views + most-recent pages.
- **Notification inbox** — in-app notifications panel.
- **Saved filters/views** — persisted per project.
- **Sort + Group By** — across list views.
- **Inline table editing** — click-to-edit cells.
- **Markdown rendering** — in descriptions and comments.
- **CSV export** — from list views.
- **Undo/redo with toast** — reversible mutations.
- **High contrast mode** — accessible theme.
- **`prefers-reduced-motion` respected** — animations suppressed.
- **PWA / Service Worker** — installable web app (VitePWA + manifest + install prompt).
- **Code splitting (React.lazy)** — per-route chunks.

### Frontend — Wiring

- **API client + React Query hooks** — one hook file per domain, consistent invalidation with `refetchType: 'all'`.
- **core / ui / pages separation** — `core/` is UI-agnostic; `ui/` is swappable theme; `pages/` is the glue.
- **Cypress E2E tests** — critical flows covered.

---

## Upcoming

### Task Model

- **Per-list custom statuses** — different status workflows per list (Medium priority).
- **Task in multiple lists** — ClickUp's "Tasks in Multiple Lists" (Low).
- **Custom fields system** — major ClickUp feature (Medium).
- **Story points** — alongside time estimates (Low).
- **Recurring tasks** — auto-recreate on completion (Medium).
- **Task templates** — save + apply task structures (Medium).
- **Custom task categories** — beyond EPIC/TASK/BUG (Low).
- **Estimate rollup (subtask → parent)** — auto-sum children's estimates (Medium).
- **Date closed tracking** — record when a task moved to DONE (Low).

### Collaboration

- **Real-time updates (WebSocket)** — live task changes (Medium).
- **Presence indicators** — who's currently viewing (Low).
- **Watcher count on cards/rows** — eye icon + count (Low).

### Views & UI

- **Table view (spreadsheet-style)** — distinct from the list view, more compact (Medium).
- **Timeline / Activity page** — dedicated audit-trail page (Low).
- **Burndown / burnup charts** — sprint tracking (Medium).
- **Velocity chart** — completed points per sprint (Low).
- **Gantt UX pass** — drag-to-reschedule, dependency arrows, zoom levels, proper timeline scrubbing (current build renders but is flagged as ugly / limited).

### Planning & Process

- **Sprint / iteration entity** — group tasks into sprints (Medium).
- **Sprint planning (backlog → sprint)** — drag from backlog into the active sprint (Medium).
- **Goals / OKRs** — (Low).
- **Milestones** — (Low).
- **Automations** — trigger/action rules (Low).
- **Checklist templates** — reusable checklist presets (Low).

### Hierarchy & Workspace

- **Workspace switcher UI** — frontend currently hardcodes the first workspace (Medium).
- **Move project between spaces UI** — not in `projects-require-space` scope; needs a dedicated dialog (Low).

### HR Module

- **Mini HR system — Vacation requests + Calendar** — request vacations/time-off, update the internal calendar, integrate with Google Calendar for syncing. Placeholders exist at `/hr-requests` and `/hr-calendar`.

### Timesheet App

- **ClickUp-style timesheet** — replicate ClickUp's timesheet feature (icons, layout, placement).

### Frontend Production

- **Test suite expansion** — see [docs/superpowers/specs/2026-04-19-test-coverage-expansion-design.md](./docs/superpowers/specs/2026-04-19-test-coverage-expansion-design.md) (Medium).
- **Error tracking (Sentry)** — frontend + backend (Medium).

### Integrations

- **Chat / messaging** — in-app chat (Low).
- **Docs / Wiki** — internal knowledge base (Low).
- **Forms (intake)** — task intake forms (Low).
- **Email notifications** — transactional email on mentions, assignments, reviews (Low).

---

## Specs & Plans

Design work lives under [docs/superpowers/](./docs/superpowers/):

- **Specs** — [docs/superpowers/specs/](./docs/superpowers/specs/)
- **Plans** — [docs/superpowers/plans/](./docs/superpowers/plans/)

Shipped (all merged to `main`):
- [Task lifecycle phases (spec)](./docs/superpowers/specs/2026-04-19-task-lifecycle-phases-design.md) · [plan](./docs/superpowers/plans/2026-04-19-task-lifecycle-phases.md)
- [Test coverage expansion (spec)](./docs/superpowers/specs/2026-04-19-test-coverage-expansion-design.md)
- [Projects require space (spec)](./docs/superpowers/specs/2026-04-21-projects-require-space-design.md) · [plan](./docs/superpowers/plans/2026-04-21-projects-require-space.md)

No specs are currently in-flight. New work goes through [brainstorming → spec → plan → implement].
