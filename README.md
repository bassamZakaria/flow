# Flow

A project management app with custom, versioned workflows: boards, lists, Gantt, calendar,
time tracking, daily planning, standups and reports. NestJS + PostgreSQL on the back end,
React + TanStack Query on the front end.

> **Status: portfolio project.** I built Flow solo and it was used day to day by a product
> team. This public copy ships with a fictional demo company ("Acme"); all integrations
> (Google sign-in, Gmail, GitHub, ClickUp) are optional and off by default.

![Board view](docs/screenshots/board.png)

| Dashboard | Lifecycle editor |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Lifecycle editor](docs/screenshots/lifecycle-editor-stage.png) |

## Quick start

Requirements: Node 20+ (22 recommended), npm 10+, Docker.

```bash
git clone <this repo> flow && cd flow
npm install
cp api/.env.example api/.env
cp web/.env.example web/.env
npm run db:up        # Postgres 16 in Docker (creates `flow` and `flow_test`)
npm run db:migrate   # run the migrations
npm run db:seed      # load the Acme demo data
npm run dev          # api on :4000, web on :5173
```

Open <http://localhost:5173> and click **Sign in as demo user**. No password or third-party
keys are needed: `AUTH_DEMO_LOGIN=true` in `api/.env` lets you sign in as any seeded account.

| Demo account | Role |
|---|---|
| `alex@example.com` | Workspace owner, platform admin |
| `priya@example.com` | Admin |
| `jordan@`, `sam@`, `taylor@`, `chris@example.com` | Members |

Port 5432 already taken by a local Postgres? Run `FLOW_DB_PORT=5433 npm run db:up` and change
the port in `DATABASE_URL` in `api/.env`. `npm run db:reset` wipes the Docker volume and
reloads the demo data. API docs (Swagger) are at <http://localhost:4000/api/docs>.

## Features

- **Custom workflows.** Each workspace defines phases and stages (Step / Gate / Final),
  versioned and immutable once published. Projects pin a version; publishing can migrate
  in-flight tasks, with a manual step mapping when stages were removed. Moves follow the
  stage order by default; extra moves ("can move to") can be enforced, with an owner/admin override.
- **Lifecycle editor.** An ordered list of phases and stages with move up/down, inline
  editing and per-stage allowed moves. Keyboard, screen-reader and mobile friendly
  ([design note](docs/lifecycle-editor.md)).
- **Views.** Kanban board, list (inline edit, group-by, saved views), Gantt timeline,
  calendar, mind map, workload heatmap, workspace-wide "Everything" feed.
- **Tasks.** Subtasks, epics, typed dependencies, checklists, attachments, comments,
  watchers, per-stage assignees and estimates, trash and restore, bulk actions, search.
- **Time and planning.** Server-side timer, timesheets, a daily "Focus" planner, vacation
  requests. (Auto-scheduling exists only as a stub endpoint.)
- **Team.** Workspaces with Owner / Admin / Member / Viewer roles, a permission matrix,
  squads, invitations, daily standup views, notifications and reminders, audit log.
- **Reports.** Over 20 report definitions (cumulative flow, cycle and lead time, burn-up, aging WIP, estimate accuracy, bug trends…), saved reports, CSV export.
- **Optional integrations.** Google sign-in, Gmail API mail, GitHub pull-request linking via
  signed webhooks, ClickUp import and sync.

## Architecture

```
web (Vite + React)  ──/api/v1──▶  api (NestJS)  ──TypeORM──▶  PostgreSQL
```

- **API** (`api/`): one NestJS module per domain under `src/apps/<feature>` (controller →
  service → entity), entities under `src/data-service/entities`, shared decorators, filters
  and utilities under `src/common`. Responses use a `{ success, data }` envelope; every
  request carries a correlation id. Env is a typed, validated class (`src/environments.ts`)
  that refuses unsafe production settings (demo login on, unsigned webhooks, weak JWT secret).
- **Web** (`web/`): strict layering so the design system can be swapped:
  `pages → ui/composites → ui/primitives → ui/atoms + tokens`, with all business logic,
  API clients and hooks in `core/` (which never imports from `ui/`).
- **Database:** Postgres only. Hand-written migrations in `api/src/database/migrations`.
  Tests run against a real Postgres database (`flow_test`), never mocks.

More detail in [docs/architecture.md](docs/architecture.md).

## Stack

| | |
|---|---|
| API | NestJS 11, TypeORM 0.3, PostgreSQL 16, class-validator, nestjs-cls, Swagger, helmet |
| Web | React 18, Vite 6, TanStack Query 5, React Router 6, Tailwind CSS 3, Tiptap, dnd-kit, React Flow (mind map), lucide icons |
| Tests | Jest + Supertest (API, against real Postgres), Vitest + Testing Library (web), Cypress (E2E, API-stubbed) |
| Tooling | npm workspaces, TypeScript 5, ESLint (typescript-eslint) |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API and web in watch mode |
| `npm run db:up` / `db:migrate` / `db:seed` / `db:reset` | Start Postgres, migrate, load demo data, wipe and reload |
| `npm test` | API integration tests (need `npm run db:up`; on another port set `TEST_DATABASE_URL=postgres://flow:flow@localhost:5433/flow_test`) and web unit tests |
| `npm run typecheck` | `tsc --noEmit` for both workspaces |
| `npm run lint` | ESLint over both workspaces |
| `npm run e2e` | Cypress suite (needs Chrome and a running web dev server) |
| `npm run build` | Production builds of both workspaces |

## Configuration

All settings are in `api/.env` (see [`api/.env.example`](api/.env.example)) and
`web/.env` ([`web/.env.example`](web/.env.example)). Everything besides the database URL and
JWT secret is optional. For a real deployment use
[`api/.env.production.example`](api/.env.production.example): demo login off, a generated
`AUTH_JWT_SECRET`, `GITHUB_WEBHOOK_SECRET` set, and `DATABASE_SYNC=false`. The API image is
built from `api/Dockerfile` and runs migrations on start.

## Project status

Flow was used internally by one product team. It is shared here as a portfolio piece, not a
maintained product: expect rough edges, no hosted demo, and no support. Known gaps are tracked
in [docs/security](docs/security).

## License

No license has been chosen yet. Until one is added, all rights are reserved.
