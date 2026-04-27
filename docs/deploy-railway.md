# Deploying Flow to Railway

Flow ships as **three Railway services** under one project:

| Service | Source | Purpose |
|---|---|---|
| `postgres` | Railway plugin | Managed Postgres 16 (provides `DATABASE_URL`) |
| `api` | this repo (root dir, `api/railway.json`) | NestJS backend; runs migrations on every deploy |
| `web` | this repo (root dir, `web/railway.json`) | Vite-built static SPA served by `serve` |

The `npm` workspace layout means **both services build from the repo root** with `--root-directory=.` (not `api/` or `web/`). Each service's config file points the builder at its workspace.

## One-time project setup

```bash
# 1. Authenticate
railway login

# 2. From the repo root, create the project
railway init flow

# 3. Add the Postgres plugin
railway add --plugin postgresql --service postgres

# 4. Create the api service, pointed at api/railway.json
railway add --service api
railway service api
railway variables --set 'RAILWAY_CONFIG_FILE=api/railway.json'

# 5. Create the web service, pointed at web/railway.json
railway add --service web
railway service web
railway variables --set 'RAILWAY_CONFIG_FILE=web/railway.json'
```

## Environment variables

Copy from the templates and paste into Railway's UI (or `railway variables --set KEY=VALUE`):

- **api:** [api/.env.production.example](../api/.env.production.example)
- **web:** [web/.env.production.example](../web/.env.production.example)

Required to flip live:

| Service | Variable | Notes |
|---|---|---|
| api | `DATABASE_URL` | Auto-set when you link the Postgres plugin (`${{Postgres.DATABASE_URL}}`) |
| api | `DATABASE_SSL=true` + `DATABASE_SSL_REJECT_UNAUTHORIZED=false` | Railway PG uses an internal cert |
| api | `DATABASE_SYNC=false` | Production must use migrations, not `synchronize` |
| api | `AUTH_JWT_SECRET` | `openssl rand -base64 48` |
| api | `CORS_ORIGIN` | Your deployed web URL (set after first web deploy) |
| api | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | If `FEATURE_AUTH_ENABLED=true` |
| web | `VITE_API_URL` | Your deployed api URL + `/api/v1` |

## Deploy

```bash
# From the repo root, with the worktree branch checked out:
git push origin worktree-postgres-and-atom-refactor
railway up --service api
railway up --service web
```

The `api` service's `startCommand` runs `npm run -w api migration:run` before booting the Nest app. The first deploy applies the baseline migration (creating the full schema); subsequent deploys are no-ops unless new migrations are added.

## Health & rollback

- **Health check:** Railway pings `/api/v1/health` every 30 s; on `db: ok` it considers the deploy live.
- **Rollback:** Railway dashboard → api service → Deployments → click an older deploy → Redeploy.
- **Logs:** `railway logs --service api` (or `--service web`).

## Adding a new migration in the deploy pipeline

```bash
# Locally, with docker compose postgres running:
npm run api:migration:generate -- src/database/migrations/MyChange

# Commit, open PR, merge — the api service's startCommand picks it up on the next deploy.
```

Never edit a migration that has already shipped to production; write a new one.
