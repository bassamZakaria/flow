# FlowPilot — Architecture

Live technical spec. Historical phase logs and the endpoint catalog have been removed — use `/api/docs` (Swagger) for current API shapes.

---

## 1. Monorepo Structure

```
~/dev-projects/flowpilot/
├── api/                  # NestJS backend
├── web/                  # Vite + React frontend
├── docker-compose.yml    # PostgreSQL (optional for local dev)
├── package.json          # npm workspaces
└── tsconfig.base.json
```

- **Package manager**: npm workspaces
- **Database**: SQLite (file-based) for dev; swap to PostgreSQL via one config line
- **Deployment**: Railway (free tier)

---

## 2. Tech Stack

### Backend
| Concern | Choice |
|---------|--------|
| Framework | NestJS 11 |
| ORM | TypeORM 0.3 + SQLite (dev) / PostgreSQL (prod) |
| Validation | class-validator + class-transformer |
| Request context | nestjs-cls |
| Docs | Swagger/OpenAPI |

### Frontend
| Concern | Choice |
|---------|--------|
| Build | Vite 6 |
| UI | React 19 + shadcn/ui + Tailwind CSS 4 |
| Server state | TanStack Query v5 |
| Client state | React Context |
| Routing | React Router v7 |
| Drag & Drop | @dnd-kit/core + @dnd-kit/sortable |
| Forms | React Hook Form + Zod |
| Rich text | Tiptap |
| HTTP | ky |
| Icons | Lucide React |

---

## 3. Backend Architecture

Follows reference-backend's pattern: feature modules under `src/apps/`, centralized data layer under `src/data-service/`, shared infra in `src/common/`.

### Folder Structure

```
api/src/
├── main.ts
├── app.module.ts
├── environments.ts
├── config/
├── common/
│   ├── decorators/     # @StringField, @NumberField, @UUIDField, @EnumField, @Transactional
│   ├── dtos/           # PaginationDto, ApiResponseDto
│   ├── enums/          # ErrorCodes, SortDirection
│   ├── filters/        # GlobalException, HTTP, Validation, TypeORM filters
│   ├── logger/
│   └── utilities/      # ExceptionUtility
├── data-service/
│   ├── entities/       # base*, user, workspace, project, board, task(+phases/steps/deps), label, squad, time-entry, activity, space, folder, saved-view
│   └── repositories/   # BaseRepository mixin + one repo per entity
├── apps/               # auth, users, workspaces, spaces, projects, tasks, boards, phases, labels, squads, time-tracking, activity, standup, saved-views, scheduling, feature-flags, import, health
└── database/migrations/
```

Each app module follows: `controller → service → repository` with `params-dtos/` and `response-dtos/` subfolders.

### Key Enums

```
-- Task-level --
TaskOverallStatus: TODO | ACTIVE | DONE | CANCELLED
TaskPriority:      URGENT | HIGH | MEDIUM | LOW | NONE
TaskType:          EPIC | TASK | BUG

-- Phase types --
PhaseType: DESIGN | DEVELOPMENT

-- Design phase statuses --
DesignStatus:
  IDLE | RESEARCH_AND_IDEATION | PENDING_DESIGN | DESIGN |
  PENDING_DESIGN_REVIEW | DESIGN_REVIEW |
  PENDING_DESIGN_COMMENT_FIXES | FIX_DESIGN_COMMENTS |
  COMPLETED

-- Development phase statuses --
DevStatus:
  IDLE | PENDING_DEVELOPMENT | DEVELOPMENT |
  PENDING_PR_REVIEW_AND_TEST | PR_REVIEW_AND_TEST |
  PENDING_PR_COMMENT_FIXES | FIX_PR_COMMENTS |
  COMPLETED

-- Done/deployment statuses --
DoneStatus:
  PENDING_DEPLOYMENT | PENDING_DEMO | PENDING_DOCUMENTATION | COMPLETED

-- Review --
ReviewRoundStatus: PENDING | IN_REVIEW | CHANGES_REQUESTED | APPROVED

-- Other --
WorkspaceRole:  OWNER | ADMIN | MEMBER | VIEWER
ProjectStatus:  ACTIVE | ARCHIVED
ActivityAction: CREATED | UPDATED | DELETED | COMMENTED | ASSIGNED |
                STATUS_CHANGED | PHASE_STARTED | REVIEW_REQUESTED |
                REVIEW_COMPLETED | ...
```

### Task Lifecycle Flow

```
── EPIC LIFECYCLE (simple container) ───────────────────────────
TODO → IN_PROGRESS → COMPLETED
  └── Contains Tasks and Bugs (children)
  └── Status derived from children's progress

── TASK / BUG LIFECYCLE ────────────────────────────────────────
Task Created (overall_status = TODO)
  └── Two phases auto-created: DESIGN (IDLE) + DEVELOPMENT (IDLE)
  └── PENDING statuses = handoff queue

── DESIGN PHASE (can start independently) ──────────────────────
IDLE → RESEARCH_AND_IDEATION → PENDING_DESIGN → DESIGN
     → PENDING_DESIGN_REVIEW → DESIGN_REVIEW ←─┐
     → PENDING_DESIGN_COMMENT_FIXES             │ (review cycle)
     → FIX_DESIGN_COMMENTS ────────────────────→┘
     → COMPLETED

── DEVELOPMENT PHASE (can start in parallel with Design) ───────
IDLE → PENDING_DEVELOPMENT → DEVELOPMENT
     → PENDING_PR_REVIEW_AND_TEST → PR_REVIEW_AND_TEST ←─┐
     → PENDING_PR_COMMENT_FIXES                           │ (review cycle)
     → FIX_PR_COMMENTS ─────────────────────────────────→┘
     → COMPLETED

── AFTER BOTH PHASES COMPLETE ──────────────────────────────────
PENDING_DEPLOYMENT → PENDING_DEMO → PENDING_DOCUMENTATION → COMPLETED
```

**Key rules:**
- Phases run **independently** — Development can start before Design finishes.
- `overall_status` is derived: ACTIVE when any phase is active, DONE when both complete.
- Phase status is a pointer — it can move forward OR backward.
- Review cycle: reviewer marks `CHANGES_REQUESTED` → a `review_round` row is created, phase reverts to `FIX_*_COMMENTS`; on re-review a new round (N+1) is created; `APPROVED` → phase `COMPLETED`.
- Step state is always **derived** from phase status: steps before = done, current = active, after = upcoming. No manual reset needed.

---

## 4. Database Schema

### Entity Relationships

```
User 1──M WorkspaceMember M──1 Workspace
User 1──M UserCapacity (per workspace)
Workspace 1──M Space 1──M Folder 1──M Project
Workspace 1──M Squad 1──M SquadMember M──1 User
Project 1──M Board 1──M BoardColumn
Project 1──M Task
Task 1──M TaskPhase (exactly 2: DESIGN + DEVELOPMENT)
TaskPhase 1──M TaskPhaseAssignment
TaskPhase 1──M PhaseStep
TaskPhase 1──M ReviewRound
Task 1──M TaskAssignee M──1 User
Task 1──M TaskDependency (predecessor/successor)
Task 1──M TaskRelationship (related/blocked-by)
Task M──M Label (via TaskLabel)
Task 1──M TaskWatcher M──1 User
Task 1──M TaskChecklist 1──M ChecklistItem
Task 1──M TaskComment, TaskAttachment, TimeEntry
Task M──1 BoardColumn
SavedView M──1 Project
StandupReport M──1 Workspace
```

### Core Tables

**user**: id (bigint PK), uuid, email, first_name, last_name, avatar_url, is_active

**workspace**: id, uuid, name, description, slug (unique), color, icon, owner_id

**workspace_member**: workspace_id + user_id (unique), role

**project**: id, uuid, workspace_id, name, description, key (e.g. "PROJ"), color, status, default_board_id, task_sequence, created_by_id

**board**: id, uuid, project_id, name, is_default

**board_column**: id, uuid, board_id, name, color, position (int), wip_limit

**task**: id, uuid, project_id, board_column_id, task_number, title, description, type, overall_status, done_status (nullable), priority, creator_id, due_date, start_date, estimated_total_minutes, position (decimal for fractional indexing)
- `overall_status` derived: TODO → ACTIVE → DONE (or CANCELLED).
- `done_status` tracks post-both-phases stages.
- `estimated_total_minutes` rolls up from `phase_step` rows.

**task_phase**: id, uuid, task_id, phase_type, status, estimated_total_minutes, started_at, completed_at
- Exactly 2 rows per task, auto-created.
- Independent status; phases can run in parallel.

**phase_step**: id, uuid, task_phase_id, step_key, assignee_id (nullable), estimated_minutes (nullable), actual_minutes (nullable), position
- One row per status per phase.
- No status column — state is derived from the parent phase's current status.
- Enables Gantt chart: each step is a segment with duration from estimates.

**task_dependency**: id, predecessor_task_id, successor_task_id, dependency_type (FINISH_TO_START | START_TO_START | FINISH_TO_FINISH | START_TO_FINISH), lag_minutes
- Used by auto-planner + Gantt for critical path.

**task_phase_assignment**: id, task_phase_id, user_id, role (ASSIGNEE | REVIEWER), assigned_at

**review_round**: id, uuid, task_phase_id, round_number, status, reviewer_id, started_at, completed_at, feedback
- Created on entering DESIGN_REVIEW or PR_REVIEW_AND_TEST.
- `CHANGES_REQUESTED` → phase reverts to `FIX_*`; on re-review, a new round is created.

**label**: id, uuid, workspace_id, name, color — joined via **task_label**.

**task_comment**: id, uuid, task_id, author_id, content

**task_attachment**: id, uuid, task_id, uploaded_by_id, file_name, file_url, file_size, mime_type

**time_entry**: id, uuid, task_id, task_phase_id (nullable), user_id, description, start_time, end_time (null = running), duration_minutes, is_manual

**user_capacity**: id, user_id, workspace_id, hours_per_day, days_off (jsonb)

**activity_log**: id, uuid, entity_type, entity_id, action, actor_id, workspace_id, project_id, old_value, new_value, metadata

### External ID Tracking (ClickUp import)

Every importable entity gets optional `external_id` (varchar, indexed) + `external_source` (varchar). UNIQUE constraint on `(external_source, external_id)` per table. Enables idempotent upsert on re-import.

---

## 5. ClickUp Import Module

1. User exports data from ClickUp (CSV/JSON).
2. Uploads via web UI → backend parses the file.
3. For each entity, lookup by `external_id`: found → update; not found → insert.
4. Re-import is safe — never duplicates.
5. Post-MVP: auto-sync via ClickUp API using external IDs.

| ClickUp | Our Entity |
|---------|-----------|
| Team/workspace | Workspace |
| Space / Folder / List | Project |
| Status columns | PhaseStep mapping |
| Task | Task + TaskPhases + PhaseSteps |
| Subtask | Task (child of Epic) |
| Tag | Label |
| Comment | TaskComment |
| Time entry | TimeEntry |
| Member | User |

Endpoint: `POST /import/upload` (multipart) → `{ imported, updated, skipped, errors[] }`.

Backend layout:

```
src/apps/import/
├── import.module.ts
├── import.controller.ts
├── import.service.ts
├── parsers/clickup-csv.parser.ts, clickup-json.parser.ts
├── clickup-mapper.service.ts
└── response-dtos/import-result.response.dto.ts
```

---

## 6. Frontend

Business logic is decoupled from UI so the theme is swappable.

```
web/src/
├── main.tsx
├── App.tsx
├── core/                    # never imports from ui/
│   ├── api/client.ts, endpoints/
│   ├── hooks/               # use-tasks, use-boards, use-projects, use-phases, use-spaces,
│   │                        #   use-squads, use-users, use-workspaces, use-views, use-favorites,
│   │                        #   use-recents, use-activity, use-timer, use-reactions,
│   │                        #   use-feature-flags, use-auth, use-theme, use-hotkeys,
│   │                        #   use-undo, use-click-outside, use-debounce
│   ├── types/
│   └── utils/
├── ui/                      # presentational, swappable
│   ├── components/          # board/, list/, task/, dashboard/, shared/
│   ├── layouts/
│   ├── primitives/          # Button, Card, Dialog, Input
│   └── theme/
├── pages/                   # dashboard, projects, board, list, gantt, calendar,
│                            #   timesheets, workload, standup, squads, profile, import, login,
│                            #   members, labels, hr-calendar, hr-requests
└── cypress/e2e/
```

**Separation rules:**
- `core/` — API, fetching, state, types, logic. Never imports from `ui/`.
- `ui/` — pure presentational. Props-in, callbacks-out.
- `pages/` — glue layer.

### Board View — Nested Phase + Step Cards

```
┌─────────────────────────────────────┐
│ PROJ-42  Fix login bug        ●HIGH │  ← Task card (expanded)
├─── Design ──────────────── 17h ─────┤
│  ✓ Research & Ideation  @Sara   4h  │  ← Phase step sub-cards
│  ✓ Design               @Sara   8h  │
│  ● Design Review         @Ahmed  2h │  ← current (highlighted)
│  ○ Fix Design Comments   @Sara   3h │
├─── Development ────────── 20h ──────┤
│  ○ Development           @Khaled 16h│
│  ○ PR Review & Test      @Ahmed  2h │
│  ○ Fix PR Comments       @Khaled 2h │
└─────────────────────────────────────┘
```

- Task card collapsed shows both phase statuses + total estimate.
- Expanded reveals Design and Development sections with step sub-cards.
- Each sub-card: assignee + estimate only.
- Step state is derived from the phase's current status.

### Routes

```
/dashboard                → index
/projects                 → project listing
/board/:projectUuid       → Kanban
/list/:projectUuid        → table/list with inline editing
/gantt/:projectUuid       → Gantt chart
/calendar/:projectUuid    → Calendar view
/timesheets               → time tracking
/workload                 → capacity view
/standup                  → standup reports
/squads                   → team management
/members                  → workspace members
/labels                   → label CRUD
/profile                  → user profile
/import                   → ClickUp import
/hr-requests              → vacation/time-off requests (WIP)
/hr-calendar              → HR team calendar (WIP)
/login                    → auth
```

---

## 7. Key Technical Decisions

- **Kanban DnD**: @dnd-kit with fractional indexing — single-row update per move.
- **Optimistic updates**: React Query `onMutate` with rollback on error.
- **Time tracking**: server-side timer state (`end_time IS NULL`), client tick via `setInterval`.
- **File attachments**: Multer → local `./uploads/`, swappable to S3.
- **Search**: SQLite `LIKE` for MVP, Postgres full-text later.
- **Real-time**: none; TanStack Query refetch + optimistic updates.

---

## 8. Patterns Reused from reference-backend

| Pattern | Source |
|---------|--------|
| BaseEntity (bigint PK + timestamps) | `reference-backend/src/data-service/entities/base.entity.ts` |
| BaseRepository mixin with CLS transactions | `reference-backend/src/data-service/repositories/base.repository.ts` |
| Field decorators | `reference-backend/src/common/decorators/field.decorators.ts` |
| Exception filter chain | `reference-backend/src/common/filters/global-exception.filter.ts` |
| Module composition | `reference-backend/src/app.module.ts` |

---

## 9. Common DTOs & Error Format

### Response envelope

```ts
// Success
{ success: true, data: T, meta?: { page, pageSize, total } }

// Error
{ success: false, error: { code: ErrorCode, message: string, details?: unknown } }
```

`ErrorCode` values: `VALIDATION_ERROR` (400) · `UNAUTHORIZED` (401) · `FORBIDDEN` (403) · `NOT_FOUND` (404) · `CONFLICT` (409) · `UNPROCESSABLE` (422) · `RATE_LIMITED` (429) · `INTERNAL` (500).

### Pagination input

```ts
class PaginationDto {
  @NumberField({ min: 1, default: 1 })            page: number;
  @NumberField({ min: 1, max: 100, default: 25 }) pageSize: number;
  @StringField({ optional: true })                sort?: string;
  @EnumField(SortDirection, { optional: true })   order?: SortDirection;
}
```

### Global exception mapping

| Thrown type | HTTP | Code |
|---|---|---|
| `class-validator` errors | 400 | `VALIDATION_ERROR` |
| `EntityNotFoundError` | 404 | `NOT_FOUND` |
| `QueryFailedError` (unique violation) | 409 | `CONFLICT` |
| `ForbiddenException` | 403 | `FORBIDDEN` |
| Any other | 500 | `INTERNAL` (scrubbed in prod) |

All exceptions logged via the `logger/` module with a correlation ID from `nestjs-cls`.

---

## 10. Environment Variables

### `api/.env`

```
NODE_ENV=development
PORT=4000
API_PREFIX=/api/v1
DATABASE_TYPE=sqlite                 # sqlite | postgres
DATABASE_URL=./data/flowpilot.sqlite
DATABASE_SYNC=false                  # NEVER true in prod — use migrations
DATABASE_LOGGING=false
SEED_ON_STARTUP=true                 # dev only
LOG_LEVEL=info
CORS_ORIGIN=http://localhost:5173
UPLOAD_DIR=./uploads
MAX_UPLOAD_MB=25
SWAGGER_ENABLED=true
```

### `web/.env`

```
VITE_API_URL=http://localhost:4000/api/v1
VITE_APP_NAME=FlowPilot
```

`environments.ts` in the backend validates these at boot via `class-validator`. The app fails fast if required vars are missing or malformed.

---

## 11. Fractional Indexing & Task Numbering

### Kanban position (`task.position`)

- Column type: `DECIMAL(20, 10)`.
- Append to column: `position = MAX(position in column) + 1000`, or `1000` if empty.
- Drag between A (100) and B (200): `position = (100 + 200) / 2 = 150`.
- Drag to top: `MIN - 1000`. Drag to bottom: `MAX + 1000`.
- **Rebalance**: if any two adjacent positions in a column differ by less than `0.0001`, renumber the whole column at `1000` increments inside a transaction. Rare.
- A single drag = one `UPDATE`. Neighbours are untouched.

Server is the source of truth — client sends `{ beforeUuid?, afterUuid? }`, server computes the position.

### Task numbers (`task.task_number` → `PROJ-42`)

- `project.task_sequence` starts at 0.
- On task insert, inside the same transaction:

  ```sql
  UPDATE project SET task_sequence = task_sequence + 1 WHERE id = $projectId RETURNING task_sequence;
  ```

- Use the returned value as `task_number`. Row-level lock prevents races.
- Numbers are **never reused**, even after hard-delete.
- Display = `${project.key}-${task.task_number}`.

---

## 12. Seed Data

`npm run api:seed` runs `SeederService.run()` in a single transaction. Idempotent: every seeded row carries `external_source='seed'` + a stable `external_id`, so re-running upserts.

- **3 users** — Sara (designer), Ahmed (reviewer), Khaled (developer).
- **1 workspace** — "FlowPilot Team".
- **1 project** — "Demo Project" (`DEMO`), default board with 4 columns.
- **2 labels** — `frontend`, `backend`.
- **8 tasks** spread across lifecycle states (TODO, Design active, Design review, Dev active, PR review with 2 rounds, Done, Epic with children).
- **Time entries** on `DEMO-4` (closed) + one **running** timer on `DEMO-5`.

`SEED_ON_STARTUP=true` runs the seed after migrations on dev boot. Prod ignores it.

---

## 13. Testing Strategy

Pragmatic pyramid — test paths likely to regress or hard to reason about.

| Layer | Tool | Scope |
|---|---|---|
| Unit (backend) | Jest | Services, mappers, state-derivation utilities |
| Integration (backend) | Jest + SQLite `:memory:` | Controllers → services → real repos |
| E2E (backend) | Jest + supertest | Full HTTP pipeline with SQLite `:memory:` |
| Unit (frontend) | Vitest + React Testing Library | Pure components and hooks with mocked API |
| E2E (frontend) | Cypress | Critical user flows |

### Critical-path tests

1. `task-lifecycle.int.spec.ts` — create task, assert 2 phases + all steps; walk Design forward; enter review; request changes; re-enter review; approve; assert exactly 2 review rounds.
2. `clickup-import.int.spec.ts` — import fixture; re-import same file (zero inserts); mutate fixture; re-import (updates only).
3. `phase-step-state.unit.spec.ts` — for each status, assert derived done/active/upcoming split.
4. `fractional-position.unit.spec.ts` — append, insert between, drag to top/bottom, trigger rebalance.

---

## 14. Scheduling Algorithm

### Inputs

- Tasks → phases → steps, each with `estimated_minutes` and `assignee_id`.
- `task_dependency` edges (predecessor → successor, type, `lag_minutes`).
- `user_capacity` per assignee (`hours_per_day`, `days_off`).
- Project start date.

### Algorithm

1. **Build DAG** — nodes = `phase_step`, edges expand from `task_dependency` (all steps of predecessor → first step of successor for `FINISH_TO_START`).
2. **Topological sort** — cycle detected → validation error pointing at the offending edge.
3. **Forward pass** per step in topo order:
   - `earliest_start = max(earliest_finish of predecessors + lag, assignee_next_available)`
   - `earliest_finish = schedule(earliest_start, estimated_minutes, assignee.capacity)` — spreads minutes across workdays respecting `hours_per_day` + `days_off`.
4. **Backward pass** — compute `latest_start` / `latest_finish` from project end.
5. **Slack** per step = `latest_start - earliest_start`. Slack 0 = **critical path**.
6. Persist on `phase_step.planned_start`, `planned_finish`, `is_critical`.

### Outputs

- Per-step planned dates → Gantt bars.
- Critical path → highlighted bars + project finish date.
- Over-capacity warnings.

Re-run on: task added/removed, estimate changed, dependency changed, capacity changed, explicit user trigger.

---

## 15. Out of Scope

| Feature | Status |
|---|---|
| Real-time updates (WebSockets/SSE) | Deferred — refetch + optimistic updates are enough |
| Email notifications | Deferred |
| Full-text search & filter DSL | SQLite `LIKE` is sufficient for current volumes |
| Multi-tenancy hardening | One workspace is fine for internal use |
| S3 / cloud storage for attachments | Local `./uploads/` with size cap |
| Custom fields | Fixed schema for now |
| i18n / l10n | English only |
| RBAC beyond workspace roles | Four roles cover current needs |
| Rate limiting | Internal network, low traffic |

Requests that touch anything in this table should be called out and deferred until scope expansion is confirmed.

---

## 16. Smoke Test Checklist

Run after any Phase-complete merge to `main`:

1. `npm run api:dev` → NestJS starts with SQLite, Swagger at `/api/docs`.
2. `GET /api/v1/health` returns green.
3. Create workspace → create project → default board auto-created with 4 columns.
4. Create tasks → 2 phases + all steps auto-created → Kanban loads → drag between columns → single-row `position` update.
5. Advance a task through Design → enter review → request changes → phase reverts and a new `review_round` exists.
6. Start timer → stop → `time_entry` has correct duration; `GET /time-entries/running` empty after stop.
7. Import ClickUp fixture → re-import same file → zero inserts, only updates.
8. `npm run web:dev` → Vite dev server → full flow through UI (list + board).
