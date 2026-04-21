# FlowPilot — UX & Functional Punch-List

**Date:** 2026-04-21
**Source:** static audit of `web/src/pages/` + `web/src/ui/` (no live clickthrough — see limitation note at bottom).
**Companion guard:** [web/cypress/e2e/smoke-every-route.cy.ts](../web/cypress/e2e/smoke-every-route.cy.ts) — catches the "blank page / error boundary / stuck-skeleton" class of regression on every route.

Items are prioritized **CRITICAL → HIGH → MEDIUM → LOW**. File:line refs are clickable from this doc.

---

## CRITICAL — data-correctness or infinite failure

1. **`members-page` ID mismatch bug.** `memberUserIds` uses `m.userId` (numeric id) but `availableUsers` filters on `u.id`. The "Add member" dropdown will show the wrong set — likely duplicates, likely doesn't hide already-added members. Fix: compare on `m.user.uuid` vs `u.uuid`. [members-page.tsx:42-43](../web/src/pages/members-page.tsx#L42-L43)

2. **Calendar, Gantt, Board, List: no error state on primary query.** If the tasks/gantt API fails, pages show infinite skeleton or blank. `isError` is never read. The ErrorBoundary wrapping the routes in [App.tsx:59-74](../web/src/App.tsx#L59-L74) only catches render-throws, not resolved-with-error queries. [calendar-page.tsx:130](../web/src/pages/calendar-page.tsx#L130), [gantt-page.tsx:135](../web/src/pages/gantt-page.tsx#L135), [board-page.tsx:32](../web/src/pages/board-page.tsx#L32), [list-page.tsx:61-76](../web/src/pages/list-page.tsx#L61-L76)

3. **`dashboard-page` fetches current user from `/users?pageSize=1`** instead of `useAuth().user`. Shows a different person if DB order shifts. [dashboard-page.tsx:25-31, 59](../web/src/pages/dashboard-page.tsx#L25-L31)

4. **`profile-page` initializes state via a render side-effect** (`if (currentUser && !initialized) setState(...)` in the render body). This triggers a setState-during-render warning and re-render loops on edge cases. Move to `useEffect`. [profile-page.tsx:44-50](../web/src/pages/profile-page.tsx#L44-L50)

5. **`commands.ts` test helper intercepts `/spaces-hierarchy`** but the real endpoint is `/hierarchy`. Any spec relying on `cy.wait('@hierarchy')` never resolves. [commands.ts:53](../web/cypress/support/commands.ts#L53)

6. **Lifecycle-step edits don't propagate to the task detail panel.** User-reported: "Design phase has all lifecycles and estimates don't propagate to the task itself." Root cause is on the frontend, not the backend: [tasks.service.ts:661](../api/src/apps/tasks/tasks.service.ts#L661) *does* recompute `task.estimatedTotalMinutes` from the sum of all step `estimatedMinutes` after every `PATCH /lifecycle-steps/:uuid`. But the three lifecycle mutations in [use-lifecycle.ts](../web/src/core/hooks/use-lifecycle.ts) invalidate `['lifecycle']` and `['tasks']` (list cache) and never `['task', uuid]`, which is the single-task cache the task detail panel reads via `useTask()` at [use-tasks.ts:16-18](../web/src/core/hooks/use-tasks.ts#L16-L18).

   - [use-lifecycle.ts:21-23](../web/src/core/hooks/use-lifecycle.ts#L21-L23) — `useTransitionPhase`
   - [use-lifecycle.ts:37-39](../web/src/core/hooks/use-lifecycle.ts#L37-L39) — `useBounceFromDemo`
   - [use-lifecycle.ts:60-63](../web/src/core/hooks/use-lifecycle.ts#L60-L63) — `useUpdateLifecycleStep`

   All three need to also `invalidateQueries({ queryKey: ['task'], refetchType: 'all' })`. Symptom: estimate total on the task detail panel looks stale until a hard refresh; phase transitions also don't reflect in the panel header. Fix is a 3-line change. Add a Cypress regression test that opens the detail panel, edits a step estimate, and asserts the task's displayed total updates in place.

---

## PRODUCTION READINESS — deeper findings (do not deploy multi-tenant without fixing P0/P1)

This section is the output of a focused pass looking for data-leak, data-loss, data-staleness, race, and feature-completeness bugs — the classes of issue that don't show up in a click-through but break in production.

### P0 — do not deploy

**PR1. Zero workspace isolation on every endpoint.** The entire REST surface (~90 routes across 18 controllers) has **no workspace membership check**. Any authenticated user can read or write any workspace's data by swapping a UUID in the URL. Auth itself is feature-flagged OFF by default ([environments.ts](../api/src/environments.ts), `FEATURE_AUTH_ENABLED`), but even when enabled, `req.user` is attached and never consulted. Concrete attacks: read any workspace's members via `GET /workspaces/:uuid/members`; promote self to OWNER via `PATCH /workspaces/:uuid/members/:userUuid`; read/modify/delete any project, task, board, squad, or comment by UUID. This is a production blocker.

Fix sketch: add a `@WorkspaceMember(minRole)` method decorator that resolves the workspace from the route (`:workspaceUuid` directly, or chased via `:projectUuid → project.workspace_id`, `:taskUuid → task.project.workspace_id`, etc.), verifies a row in `workspace_member` matching `req.user.id` with role ≥ `minRole`, else 403. Apply to every controller method. List endpoints (`GET /workspaces`, `GET /squads`) additionally need to filter to the caller's memberships, not return the full table. Turn `FEATURE_AUTH_ENABLED` on by default in prod.

**PR2. Auto-scheduling is a stub.** [scheduling.service.ts:28-31](../api/src/apps/scheduling/scheduling.service.ts#L28-L31) literally reads:

```ts
async schedule(projectUuid: string): Promise<{ scheduled: number }> {
  this.logger.warn('Scheduling service is pending rewrite for lifecycle model');
  return { scheduled: 0 };
}
```

The Gantt page's "Run scheduler" button calls this, the server logs a warning, nothing is written to `phase_step.planned_start/finish`, and the Gantt timeline stays empty. All of HIGH #6-10 (missing dep arrows, no drag-to-reschedule, no zoom, no real data) are downstream of this: the backend feature doesn't exist. The README lists "Auto-scheduling" under Built Features — that's wrong. Options: (a) mark as NOT built in README + roadmap and descope Gantt to read-only until the scheduler is rewritten for the new lifecycle model; (b) rewrite the scheduler per [docs/architecture.md §14](./architecture.md#14-scheduling-algorithm) against `task_lifecycle_step` instead of the deleted `phase_step`.

**PR3. Attachments: backend complete, zero frontend UI.** `POST/GET/DELETE /tasks/:uuid/attachments` exist with multer upload + activity log hooks. Grep for `attachment`/`Attachment`/`upload` under `web/src/` returns zero matches. No `AttachmentSection`, no upload button, no list view. The feature is unreachable from the app.

### P1 — correctness / staleness

**PR4. Frontend cache invalidation holes** (extended from CRITICAL #6).

| Hook | Invalidates | Missing | Severity |
|---|---|---|---|
| [useUpdateLifecycleStep](../web/src/core/hooks/use-lifecycle.ts#L54-L66) | `['lifecycle']`, `['tasks']` | `['task']` — detail panel reads `estimatedTotalMinutes` from single-task cache | Critical |
| [useTransitionPhase](../web/src/core/hooks/use-lifecycle.ts#L17-L27) | `['lifecycle']`, `['tasks']`, `['lifecycle-log']` | `['task']` — detail panel header shows stale phase status | High |
| [useBounceFromDemo](../web/src/core/hooks/use-lifecycle.ts#L30-L43) | `['lifecycle']`, `['tasks']`, `['lifecycle-log']` | `['task']` | High |
| [useMoveTask](../web/src/core/hooks/use-tasks.ts#L73-L81) | `['tasks']` | `['task']` — if detail panel open for the moved task, `boardColumnId`/`position` go stale | Medium |

Fix: add `['task']` invalidation to all four. Add a regression test (open detail panel, edit step estimate, assert total updates in place).

**PR5. Missing transactions on multi-row writes.**

- [tasks.service.ts:645-664](../api/src/apps/tasks/tasks.service.ts#L645-L664) `updateLifecycleStep` — step save + task estimate update run sequentially outside a transaction. A failed task update leaves the system with the new step estimate but the old task total.
- [tasks.service.ts:669-694](../api/src/apps/tasks/tasks.service.ts#L669-L694) `move` — fractional position update and any potential rebalance aren't wrapped. Concurrent moves to the same column race.
- [time-tracking.service.ts:66-76](../api/src/apps/time-tracking/time-tracking.service.ts#L66-L76) `stopTimer` — concurrent stop on same timer can double-write `endTime`.
- [time-tracking.service.ts:100-113](../api/src/apps/time-tracking/time-tracking.service.ts#L100-L113) `update` — if both `startTime` and `endTime` change, the duration recompute and save can diverge.
- [tasks.service.ts:717-740](../api/src/apps/tasks/tasks.service.ts#L717-L740) comment add/update — single-row but no activity log.

**PR6. Race conditions.**

- [tasks.service.ts: `reserveNextTaskNumber`](../api/src/apps/tasks/tasks.service.ts) uses `UPDATE project SET task_sequence = task_sequence + 1` then SELECTs the new value. Comment concedes SQLite has no row-level lock and claims "good enough for MVP" — true, but the same code runs on Postgres in prod, where it needs `SELECT ... FOR UPDATE` on the `project` row (or the atomic `UPDATE ... RETURNING` pattern [docs/architecture.md §11](./architecture.md#11-fractional-indexing--task-numbering) specifies). Currently two concurrent creates can duplicate task numbers under contention.
- [time-tracking.service.ts:36-64](../api/src/apps/time-tracking/time-tracking.service.ts#L36-L64) `startTimer` stops all running timers (lines 40-50) and then inserts a new one. Between the stop-loop finishing and the insert, another request can also stop-and-insert, leaving two running timers. Fix: do both inside one transaction and add a partial unique index on `(user_id) WHERE end_time IS NULL`.
- [workspaces.service.ts:74-82](../api/src/apps/workspaces/workspaces.service.ts#L74-L82) `uniqueSlug` — check-then-insert across threads can still collide. Rely on the DB unique constraint + retry-on-conflict instead.

**PR7. Missing rollups.**

- `task.estimatedTotalMinutes` is recomputed on step update but **not on step delete**, and **not on `bounceFromDemo`** even though the bounce inserts fresh Dev step rows ([task-lifecycle.service.ts:180-310](../api/src/apps/tasks/task-lifecycle.service.ts)) that carry estimates. Task totals drift after a bounce.
- `phase_attempt.totalTimeMinutes` is set on rotate/close but not refreshed when a step within the attempt is mutated or deleted.
- Epic progress is derived on read, not cached — concurrent child updates can return inconsistent snapshots.

**PR8. Activity log is ~10% of what the README claims.** CLAUDE.md says "log meaningful changes (status transitions, date changes, estimate changes)". The following mutation paths do NOT log anything:

- Task move (board column / position change) — [tasks.service.ts:669-694](../api/src/apps/tasks/tasks.service.ts#L669-L694)
- Task soft-delete — [tasks.service.ts:584-587](../api/src/apps/tasks/tasks.service.ts#L584-L587)
- Convert-to-epic — [tasks.service.ts:592-604](../api/src/apps/tasks/tasks.service.ts#L592-L604)
- Step assignee/estimate update — [tasks.service.ts:645-664](../api/src/apps/tasks/tasks.service.ts#L645-L664)
- Comment add / update / remove — [tasks.service.ts:717-740](../api/src/apps/tasks/tasks.service.ts#L717-L740)
- Attachment remove, dependency remove, relationship remove, checklist remove, checklist-item remove, watcher remove
- Project update — [projects.service.ts:98-114](../api/src/apps/projects/projects.service.ts#L98-L114)
- Workspace update — [workspaces.service.ts:101-105](../api/src/apps/workspaces/workspaces.service.ts#L101-L105)

Fix: one `ActivityLogInterceptor` or decorator threaded through these services. Don't do it ad hoc — it'll keep drifting.

**PR9. Soft-delete filtering inconsistent.** `task.remove` soft-deletes via `softRemove`, but list queries (`findByProject`, `findByWorkspace`, `findByBoard`) don't pass `{ withDeleted: false }` nor filter on `deletedAt IS NULL`. Depending on TypeORM defaults they may or may not hide soft-deleted rows. Audit every list endpoint against the entity's soft-delete columns — same holes probably exist for `task_comment`, `task_watcher`.

**PR10. N+1 query on task detail read.** [tasks.service.ts:318-390](../api/src/apps/tasks/tasks.service.ts#L318-L390) `findByIdWithDetails` issues 9 sequential queries (assignees, labels, comments, attachments, incoming deps, outgoing deps, incoming rels, outgoing rels, parent, subtasks). Batch with `relations: { ... }` on a single findOne or use a custom QueryBuilder with joins. User-visible effect: every task detail open has a ~100-500ms server RTT penalty.

### P2 — feature gaps vs README / UX completeness

**PR11. Review rounds — no UI.** `ReviewRound` entity and lifecycle logic exist. No component surfaces round number, reviewer feedback, approve/request-changes buttons. The documented review cycle (enter review → CHANGES_REQUESTED → revert to FIX_* → re-enter → APPROVED) is unreachable from the UI. Users just see a status string change.

**PR12. Feature flags — no admin UI.** Readable via `GET /feature-flags`; toggled only via env vars / restart. README lists "Feature flags" under Built. Either add an admin UI or reword the README.

**PR13. Workload page "custom" date range.** [workload-page.tsx:40](../web/src/pages/workload-page.tsx#L40) hardcodes 5 days when `range === 'custom'` — no actual date picker. Custom range is fake.

**PR14. ClickUp import — no user feedback on partial failure.** Backend collects `errors[]` but the UI only shows counts. A re-import that silently skips 50 rows looks identical to a clean one.

**PR15. Timesheet reports endpoint** exists but no report composer UI — only an auto-generated weekly grid. Phase-scoped time entries supported at the entity level, no filter in the UI.

### P3 — code quality / tech debt

- **65 inline `<button>` tags** vs 11 `Button` primitive imports — inconsistent focus, hover, disabled states.
- **~7 `as Record<string, unknown>`** casts in task-detail-panel hiding mutation payload type holes.
- **No `.catch()` error sinks** found in backend (good) but several frontend manual `apiClient.get` calls with no error handling (board/calendar label queries).

---

## HIGH — obvious broken or bad UX

### Gantt (the one the user named explicitly)

6. **No dependency arrows.** `data.dependencies` is fetched, typed, and dropped on the floor. [gantt-page.tsx:32](../web/src/pages/gantt-page.tsx#L32)
7. **No drag-to-reschedule.** Chart is read-only; only `POST /scheduling/run` rewrites everything.
8. **No zoom / no timeline ticks.** Fixed scale, just start/end text labels at the edges. Timeline uses raw divs with percent-width — overlapping bars overlap; text overflows. [gantt-page.tsx:164-175](../web/src/pages/gantt-page.tsx#L164-L175)
9. **Task labels truncated to 12 chars with no tooltip.** [gantt-page.tsx:172](../web/src/pages/gantt-page.tsx#L172)
10. **"Run scheduler" success banner isn't dismissible** — sticks until refresh. [gantt-page.tsx:126-133](../web/src/pages/gantt-page.tsx#L126-L133)

### Task Detail Panel

11. **~8 mutations with no `onError`.** `updateTask.mutate` is called silently on title/desc/priority/assignee/date/column/estimate. A failed save shows nothing. [task-detail-panel.tsx:69,75,134,154,163,175,182](../web/src/ui/components/task/task-detail-panel.tsx)
12. **Inline estimate and PR URL inputs are raw `<input>`** — no dark-mode classes, no consistent focus state, not using the `Input` primitive. [task-detail-panel.tsx:391,498](../web/src/ui/components/task/task-detail-panel.tsx#L391)
13. **Title edit has no Cancel button** — only save-on-blur / save-on-Enter. Confusing.
14. **Description edit has no unsaved-changes warning** on navigation.

### HR Requests

15. **`window.prompt` for rejection feedback, `window.confirm` for cancel** — bypasses the Dialog primitive, blocks the event loop. [hr-requests-page.tsx:54,58](../web/src/pages/hr-requests-page.tsx#L54)
16. **Approvals tab query always runs** (`useVacationRequests({ status: Pending, pageSize: 1 })`) regardless of active tab. Missing `enabled` guard. [hr-requests-page.tsx:37](../web/src/pages/hr-requests-page.tsx#L37)

### Views & Lists

17. **List CSV export exports only the current page**, not all filtered tasks. Misleading. [list-page.tsx:207](../web/src/pages/list-page.tsx#L207)
18. **Board has no empty state** when the board has zero tasks — blank columns.
19. **Calendar silently drops tasks without a due date.** No indicator. [calendar-page.tsx:103](../web/src/pages/calendar-page.tsx#L103)
20. **Calendar uses `window.innerWidth` inline in render** — re-reads on every render without a ResizeObserver. [calendar-page.tsx:275](../web/src/pages/calendar-page.tsx#L275)
21. **Calendar has only a month view.** No week / day switch.

### Mutations & Feedback

22. **`members-page` — no toast** on add/update/remove. Silent. [members-page.tsx](../web/src/pages/members-page.tsx)
23. **`labels-page` — no explicit `onError`** callbacks on mutations. Silent on failure. [labels-page.tsx](../web/src/pages/labels-page.tsx)
24. **`list-page` inline edits show no pending state** — click seems to do nothing while the PATCH is in flight. [list-page.tsx:747-851](../web/src/pages/list-page.tsx#L747-L851)

### Dark Mode Gaps

25. **`import-page` error + warning panels have no `dark:` classes.** Unreadable in dark mode. [import-page.tsx:60,85-95](../web/src/pages/import-page.tsx#L60)

### Standup & Timesheets

26. **`standup-page` hardcodes "local time"** — ignores user/workspace timezone. [standup-page.tsx:239](../web/src/pages/standup-page.tsx#L239)
27. **`standup-page` has no report composer** (no Yesterday / Today / Blockers fields). README claims it does. Endpoint is `generate`-only.
28. **`timesheets-page` has no "create manual entry" UI.** Delete exists, create doesn't — ask the user to add time from the task detail timer only. [timesheets-page.tsx](../web/src/pages/timesheets-page.tsx)
29. **`timesheets-page` week-grid uses inline `gridTemplateColumns`** — no responsive breakpoint for narrow screens. [timesheets-page.tsx:287-318](../web/src/pages/timesheets-page.tsx#L287-L318)

---

## MEDIUM — rough edges

30. **65 inline `<button>` tags vs 11 `<Button>` primitive imports.** Inconsistent focus/hover/disabled states across the app. One large sweep.
31. **`notification-inbox` rows aren't clickable** — can't navigate to the task. Refetch interval is also 30 s. [notification-inbox.tsx:179](../web/src/ui/components/shared/notification-inbox.tsx#L179)
32. **Sidebar "remove from favorites" is hover-only** (`hidden group-hover:block`) — unreachable on touch. [sidebar.tsx:141](../web/src/ui/layouts/sidebar.tsx#L141)
33. **`filter-bar`: no active-filter count badge; sort button doesn't show active direction.** Dropdowns don't auto-close after selection.
34. **Dashboard doesn't refresh** when a task is mutated elsewhere (board/list). Invalidation chain misses dashboard's widget queries.
35. **`workload-page` shows "Loading workload data…"** text instead of a Skeleton. [workload-page.tsx:194-195](../web/src/pages/workload-page.tsx#L194-L195)
36. **`profile-page` Camera icon on the avatar looks clickable but isn't.** [profile-page.tsx:109](../web/src/pages/profile-page.tsx#L109)
37. **`profile-page` theme/density/date-format are localStorage-only** — don't sync across tabs or devices.
38. **Task detail panel: 7+ `as Record<string, unknown>` casts** hide type holes in the mutation payloads.
39. **`members-page`, `labels-page`, `squads-page` gate the search input** on list size (`length > 5` / `> 3`). Should always be visible.
40. **`squads-page` move-member button** shows even when there are no other squads — should be disabled. [squads-page.tsx:321](../web/src/pages/squads-page.tsx#L321)
41. **`import-page` has no file-size / content-type validation** beyond the `accept` attribute.
42. **App-shell user menu** has no keyboard arrow-key nav and no focus trap.
43. **High-contrast toggle button** has `aria-pressed` but no visible pressed state.
44. **Command palette** has no result-count badge; placeholder text truncates on mobile.

---

## LOW — polish

45. **Sidebar recents/favorites** have no keyboard navigation, no `<h3>` headings.
46. **Filter-bar dropdown** (saved views) can exceed viewport width on mobile (`w-64`).
47. **Dialog** doesn't lock body scroll at the page level (content scrolls within).
48. **`Select` primitive** lacks placeholder-option styling.
49. **README said "frontend hardcodes first workspace"** — it doesn't anymore; [workspace-switcher.tsx](../web/src/ui/layouts/workspace-switcher.tsx) is fully functional. Remove that Upcoming item.
50. **README lists 6 dashboard widgets**, the page renders 8 (2 HR widgets added). Update the list in [README.md](../README.md#backend--domain) when we next touch it.

---

## What's fine

- Kanban drag-and-drop, column reorder, fractional indexing.
- Command palette keyboard handling (Cmd+K open, Esc close, ↑↓ nav, Enter select, `role="combobox"` + `role="listbox"` wiring).
- ErrorBoundary around every route in App.tsx.
- Dialog primitive: Esc close, focus trap, focus restoration.
- Workspace switcher now fully wired (contradicts stale README).
- TanStack Query invalidation pattern in most hooks.
- Cypress coverage is already thorough on most views — see inventory below.

---

## Existing Cypress coverage (from audit)

| Route | Coverage | Gap |
|---|---|---|
| `/dashboard` | happy-path | error boundary |
| `/projects` | thorough | error boundary |
| `/board/:projectUuid` | thorough | error boundary, no-permissions |
| `/list/:projectUuid` | thorough | error boundary |
| `/calendar/:projectUuid` | thorough | empty-month, error boundary |
| `/gantt/:projectUuid` | happy-path | no-data, scheduler error, error boundary |
| `/timesheets` | happy-path | timer interactions, error boundary |
| `/workload` | happy-path | error boundary |
| `/standup` | thorough | generation error, error boundary |
| `/squads` | thorough | error boundary |
| `/members` | thorough | error boundary |
| `/labels` | thorough | error boundary |
| `/profile` | happy-path | save failure, error boundary |
| `/import` | thorough | upload validation, error boundary |
| `/hr/calendar` | smoke | actual interactions, no-data |
| `/hr/requests` | thorough | permission denied |
| `/login` | smoke | — |

**No single "visit every route and check health" spec exists.** [web/cypress/e2e/smoke-every-route.cy.ts](../web/cypress/e2e/smoke-every-route.cy.ts) fills that gap — see the separate spec file.

---

## Prioritization recommendation

Tackle in this order:

1. **Critical 1 + 5** (members-page ID bug + Cypress alias path bug) — data-correctness, 15-minute fixes.
2. **Critical 2** (silent query errors on 4 pages) — one shared pattern: `isError` → render `<QueryErrorState />` primitive. Add the primitive, apply to board/list/calendar/gantt.
3. **Critical 3-4** (auth current user on dashboard, render side-effect on profile) — small, correctness.
4. **High 6-10** (Gantt rebuild) — merits its own spec. Use a library (`@nivo/gantt`, `react-gantt-task`, or `visx`) rather than patching the div-percent implementation.
5. **High 11-14** (Task detail panel error feedback + inline inputs) — `useUpdateTask` centralizes it, so one hook tweak + primitive swap.
6. **High 15-16** (HR Requests dialogs) — replace `window.prompt`/`confirm` with Dialog.
7. **High 17-29** (everything else in HIGH) — batch by theme: list/CSV, dark-mode gaps, standup composer.
8. **Medium/Low** — cosmetic sweep, one PR per cluster.

---

## Limitation

This audit is static (reading code + running code search). It is **not** a click-through. Items marked "no empty state" and "no error state" are verified by reading the render branches of each page. Items like "button seems to do nothing at runtime" are *not* caught here — the Cypress smoke spec catches blank/error-boundary routes automatically, but behavioural regressions still need targeted specs.
