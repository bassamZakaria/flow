# Flow

A project management app I built solo for a product team that used it every day. Tasks move
through a workflow you define (design, development, review, release), and the app tracks who
owns each stage, how long it took, and what is late.

NestJS + PostgreSQL API, React + TanStack Query front end, and an MCP server so AI coding
agents can work tasks end to end. This public copy runs on a fictional demo company, "Acme",
and needs no third-party keys.

![Demo: sign in, dashboard, board, task, lifecycle editor](docs/screenshots/demo.gif)

| Board | Lifecycle editor | Mobile |
|---|---|---|
| ![Board](docs/screenshots/board.png) | ![Lifecycle editor](docs/screenshots/lifecycle-editor-stage.png) | ![Mobile](docs/screenshots/lifecycle-editor-mobile.png) |

## Run it locally

You need Node 20+, npm and Docker.

```bash
npm install
cp api/.env.example api/.env && cp web/.env.example web/.env
npm run db:up && npm run db:migrate && npm run db:seed
npm run dev
```

Open <http://localhost:5173> and click **Sign in as demo user** (`alex@example.com`, the
workspace owner). Other demo accounts: `priya@`, `jordan@`, `sam@`, `taylor@`, `chris@example.com`.
The API docs are at <http://localhost:4000/api/docs>.

If port 5432 is taken, run `FLOW_DB_PORT=5433 npm run db:up` and change the port in
`api/.env`. `npm run db:reset` gives you a fresh demo database.

## What it does

- **Workflows.** Each workspace defines its own phases and stages. Versions are published and
  pinned per project; publishing can move in-flight tasks to the new version. Tasks follow the
  stage order, and you can allow extra moves (send back for fixes, skip ahead), optionally
  enforced, with an override for roles that can manage workflows.
- **Tasks and views.** Board, list, calendar, Gantt timeline and mind map views; subtasks,
  dependencies, checklists, comments, attachments and per-stage assignees and estimates.
- **Time and people.** Timer and timesheets, a daily planner, standup summaries, squads,
  workload, roles and permissions, an audit log.
- **Reports.** Cycle time, cumulative flow, estimate accuracy and about 20 more.
- **Agent-friendly SDLC (MCP).** Admins create agent accounts with revocable API keys. Through
  the bundled MCP server an agent like Claude Code can create or pick up a task, move it
  through the workflow, link its pull request, and read and answer review comments, with
  normal member permissions inside its own workspace. See [docs/mcp.md](docs/mcp.md).
- **Integrations (optional, off by default).** Google sign-in, Gmail, GitHub pull-request
  webhooks, ClickUp import and sync.

## How it's built

- `api/`: NestJS 11, TypeORM, PostgreSQL 16. One module per domain, hand-written migrations,
  validated config that refuses unsafe production settings.
- `mcp/`: MCP server (official TypeScript SDK, stdio) that calls the REST API with an agent key.
- `web/`: React 18, Vite, TanStack Query, Tailwind. UI is layered (atoms → primitives →
  composites → pages) so the design system can be swapped without touching business logic.
- Tests: about 550 API integration tests against a real Postgres and 140+ web unit tests
  (Vitest). There is also a Cypress suite, but most of it is out of date (see Status).

`npm test`, `npm run typecheck` and `npm run lint` run the checks. More detail in
[docs/architecture.md](docs/architecture.md) and the
[lifecycle editor design note](docs/lifecycle-editor.md).

## Status

A portfolio project, not a maintained product. It was used internally by one team; expect
rough edges. Auto-scheduling is only a stub, and most of the Cypress suite needs updating
(the route smoke test and the workflow editor spec pass).
[docs/security/workspace-scope.md](docs/security/workspace-scope.md) explains how workspace access is enforced and lists its known limits.

## History

This repository starts from a cleaned copy of the original history. The original repository
is kept private as [bassamZakaria/flow-archive](https://github.com/bassamZakaria/flow-archive),
so the link only works for its owner. Its `main` branch has 790 commits, from the first commit
on 2026-04-11 to the last on 2026-08-05.

## License

No license yet, so all rights are reserved.
