# Flow — Project Instructions

## Database (Postgres only)

- **Postgres is the only supported database.** Don't introduce a second dialect — feature flags are not the right tool for a database swap.
- Local dev: start Postgres with `docker compose up -d postgres` (defined in [docker-compose.yml](./docker-compose.yml)). The init script auto-creates `flow` (dev) and `flow_test` (tests).
- Connection string lives in `DATABASE_URL`. The env validator rejects anything that doesn't start with `postgres://` or `postgresql://`.
- Migrations: all SQL is hand-written `QueryRunner.query` (no schema-builder DSL), naming `TIMESTAMP-Description.ts` under `api/src/database/migrations/`. Use the canonical TypeORM scripts (`migration:create`, `migration:generate`, `migration:run`, `migration:revert`).
- Column types: use `'timestamp'` for date/time columns (never `'datetime'`, never `'text'` for dates). Booleans are native; JSON columns use `'jsonb'`.
- Tests connect to a real Postgres at `flow_test`; helpers wipe the schema before each run via `dropSchema: true` + `synchronize: true`. Never mock the database.

## Backend (NestJS) — aligned with reference-backend conventions

- Folder-per-feature inside `api/src/apps/<feature>/`: controller, service, DTOs (subfoldered as `request-dtos/`, `response-dtos/`, `params-dtos/` when more than one), entities live under `api/src/data-service/entities/<domain>/`.
- Module pattern: `controller → service → entity`. One module per domain. Register entities in `TypeOrmModule.forFeature()`.
- Entities extend `BaseEntity` (auto-increment PK + `createdAt`/`updatedAt`), `BaseUuidEntity` (adds public `uuid`), or `BaseDeletableEntity` (adds soft-delete). Don't create new bespoke base classes.
- DTOs: validate with the project's field decorators (`@StringField`, `@UUIDField`, `@EnumField`, `@DateField`, `@NumberField`, `@BooleanField`). Don't reach for raw `class-validator` decorators — extend the field-decorator set if something is missing.
- Errors: throw via `ExceptionUtility` helpers (`notFound`, `badRequest`, `conflict`, `forbidden`). Never `throw new HttpException(...)` directly.
- Activity logging: log meaningful changes (status transitions, date changes, estimate changes) with `oldValue` / `newValue`.
- Env: typed via `Environment` class in [api/src/environments.ts](./api/src/environments.ts), validated with `class-validator` at boot. Add new vars there, with a default + a validator decorator. Read via `getEnv()`.
- Path aliases: `@/*` → `src/*`. Prefer aliases over `../../..` chains.

## Frontend Architecture (swappable design system)

The frontend has **three layers**, in strict dependency order:

```
pages/  →  ui/composites/  →  ui/primitives/  →  ui/atoms/  +  ui/tokens.ts
core/   ───────────────────────────────────────────────────────┘ (business logic)
```

- **`web/src/ui/tokens.ts`** — single source of truth for color/spacing/radius/typography tokens. Components reference tokens, never raw Tailwind palette colors (`text-slate-500` is OK; `text-[#94a3b8]` is not).
- **`web/src/ui/atoms/`** — irreducible building blocks: `Icon`, `Text`, `Stack`, `Inline`, `Surface`, `VisuallyHidden`. Pure JSX + className. No state, no callbacks beyond DOM events.
- **`web/src/ui/primitives/`** — composed UI atoms: `Button`, `Input`, `Select`, `Textarea`, `Checkbox`, `Card`, `Dialog`, `SideSheet`, `Badge`, `Chip`, `Menu`, `MenuItem`, `Tooltip`, `Spinner`, `Skeleton`, `Avatar`, `EmptyState`. Only depend on `atoms/` and `tokens.ts`. No business logic, no API calls, no React Query.
- **`web/src/ui/composites/`** (formerly `ui/components/`) — feature-shaped views: `KanbanColumn`, `TaskCard`, `FilterBar`. Compose primitives + atoms; receive data via props.
- **`web/src/ui/layouts/`** — application chrome: `AppShell`, `Sidebar`, `PageHeader`, `WorkspaceSwitcher`, `MobileBottomNav`, `HealthBadge`, `FeatureRoute`. Same dependency rules as `composites/` (atoms + primitives + `core/` hooks where the widget is shell-scoped — see "shell widget exception" below).
- **`web/src/ui/members/`, `web/src/ui/settings/`** — domain-specific views that don't fit `composites/` because they are glue between `core/` hooks and a single page. Treat them as `composites/` for layering purposes.
- **`web/src/core/`** — business logic, API clients, hooks, types, utils. **Never imports from `ui/`.**
- **`web/src/pages/`** — glue layer; imports from both `core/` and `ui/`, wires them together.

**The swap rule:** to change the visual theme or replace the underlying component library, only `ui/atoms/`, `ui/primitives/`, `ui/tokens.ts`, and `tailwind.config.ts` change. `core/`, `pages/`, `ui/composites/`, and `ui/layouts/` stay untouched. PRs that violate this layering are rejected.

**Shell-widget exception:** a small set of self-contained widgets that have no single owning page may call `core/hooks/` directly. These are: `HeaderTimer`, `HealthBadge`, `NotificationInbox`, dashboard widgets (`MyTasks`, `RecentActivity`, `TimeSummary`), `MigrationPreviewDialog`, `PublishImpactDialog`, `ProjectMigrationBanner`, the task `TaskDetailPanel` shell, and `CreateTaskDialog`. Composites OUTSIDE this allowlist must remain pure and receive data via props.

### Frontend layout rules
- Every element must fit without overflow or text wrapping on 1280px+ screens. Mentally test: "would this break on a 13-inch MacBook?"
- Buttons: always `whitespace-nowrap shrink-0`. Button text never wraps to a second line.
- Long text (titles, emails, PR titles, descriptions): always `truncate` or `line-clamp-2`.
- Flex rows: use `flex-wrap gap-1.5` or `gap-2`. Never rely on everything fitting on one line.
- When a row has more than 4 elements, split into separate rows.
- Selects in tight spaces: `min-w-0 flex-1` so they shrink. No fixed widths unless the content is predictable (e.g., priority dropdown).
- Badges/tags: `shrink-0` so they're never squished.

### Frontend style guidelines
- Follow ClickUp's aesthetic: clean, minimal, whitespace, functional. No visual clutter.
- Spacing: `space-y-4` or `space-y-6` between sections, `gap-2` within rows.
- Font sizes: `text-xs` for metadata/labels, `text-sm` for body, `text-lg` / `text-xl` for headings.
- Every styled element must include `dark:` variant classes.
- Use existing primitives — never build custom HTML for something a primitive already handles. If a primitive is missing, **add it** rather than inlining a one-off.
- Icons: import via the `Icon` atom (`<Icon name="x" size="md" />`), never `import { X } from 'lucide-react'` directly inside `composites/` or `pages/`.

### States
- **Loading**: use `Skeleton` for initial page/section loads. Never show empty content while loading.
- **Empty**: always render `EmptyState` with a helpful message. Never show a blank area.
- **Error**: show error inline (`text-red-600`). Never swallow errors silently.
- **Mutation pending**: `disabled={mutation.isPending}` on the trigger button.

### Lists & performance
- Any list that could grow past 50 items must have pagination (use `Pagination` primitive) or a render limit with "Show more".
- Lists with 5+ items: add a search/filter input.
- Kanban columns: max 50 visible cards, load more on demand.
- When `groupBy` is active in tables, each group respects the same render limit.

### Forms & accessibility
- Every interactive element has an `aria-label` or a visible `<label>`.
- Inline edit: click to edit, blur/Enter saves, Escape cancels.
- After a successful mutation, invalidate queries with `refetchType: 'all'` so the UI updates immediately.

## Frontend Code

- One hook file per domain in `web/src/core/hooks/`: `use-tasks.ts`, `use-lifecycle.ts`, `use-pull-requests.ts`, etc.
- One API client file per domain in `web/src/core/api/endpoints/`.
- Types in `web/src/core/types/domain.ts` mirror backend entities — keep them in sync.
- No inline styles except for truly dynamic values (computed positions, data-driven colors).
- Query invalidation after every mutation. Use `refetchType: 'all'` for data visible on screen.
