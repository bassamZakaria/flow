# FlowPilot

Internal project management tool (ClickUp/Jira clone). MVP scope: Tasks + Kanban Boards + Time Tracking.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full plan.

## Quick start

```bash
# Install everything
npm install

# Start both api + web concurrently
npm run dev

# Or individually:
npm run api:dev    # http://localhost:4000 (Swagger at /api/docs)
npm run web:dev    # http://localhost:5173
```

## Monorepo layout

```
flowpilot/
├── api/                  # NestJS backend
├── web/                  # Vite + React frontend
├── ARCHITECTURE.md       # Plan & architecture (single source of truth)
└── package.json          # npm workspaces
```

## Stack

- **Backend:** NestJS 11 + TypeORM + SQLite (dev) / PostgreSQL (prod)
- **Frontend:** Vite + React 19 + shadcn/ui + Tailwind + TanStack Query
- **Package manager:** npm workspaces
- **Deploy target:** Railway

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start api + web concurrently |
| `npm run api:dev` | Start only the API |
| `npm run web:dev` | Start only the web app |
| `npm run api:seed` | Load dev seed data |
| `npm run api:migration:run` | Run pending migrations |
| `npm run build` | Build both workspaces |
| `npm test` | Run api test suite |
