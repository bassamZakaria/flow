# Follow-up: make WorkspaceScopeGuard fail-closed (finding A1)

**Status:** deferred from the 2026-07 security-hardening pass. All the concrete
cross-workspace *data leaks* were fixed in that pass (reports, standup, demos,
saved-views, daily-planner scoping, confused-deputy task links, PR-webhook
ambiguity, bulk-task membership). This document captures the remaining
defence-in-depth change and why it needs its own tested pass.

## The gap

`api/src/apps/auth/workspace-scope.guard.ts` still **fails open**: when an
authenticated, non-`@Public`, non-`@SkipWorkspaceScope` route cannot be tied to a
workspace, `canActivate` returns `true` (see the `if (workspaceId === null) return true`
and the terminal `return null` → allow). A *future* workspace-scoped route added
without an anchor would silently be world-readable to any authenticated user.

The fix is to **deny** in that case, so a new route fails closed until it is
explicitly anchored or marked global. This is safe only once every legitimately
global route is marked — otherwise the flip 403s working functionality.

## Why it needs a dedicated pass (per-route audit)

Flipping the default is one line; marking every global route correctly is not.
The audit found three categories that each need a deliberate decision:

1. **Genuinely global / user-scoped — mark `@SkipWorkspaceScope` (class-level):**
   `users` (@SystemAdmin), `hr` (org-wide), `notifications` (own),
   `auth/me`. Their services already enforce ownership / admin, so skipping the
   *workspace* check is correct.

2. **Mixed controllers — mark per route, NOT per class:** e.g. `reminders`
   (`tasks/:taskUuid/reminders` IS workspace-anchored via the task and must stay
   enforced, but `GET /reminders` / `DELETE /reminders/:uuid` are user-scoped).
   A class-level skip here would *open* the anchored routes — a regression.

3. **Ambiguous workspace-vs-user data — decide the intended scope first:**
   `time-entries` list / running / reports (are timesheets "my own across
   workspaces" or "this workspace's team"?). The answer changes whether they get
   a workspace anchor or a user filter. Today they are unresolvable and rely on
   fail-open; under fail-closed they must be given an explicit contract.

## Recommended execution

1. Add `@SkipWorkspaceScope` to category (1) and the specific routes in (2).
2. Decide and implement the scope for each route in (3) (anchor or user-filter in
   the service).
3. Flip the default in `canActivate` to `ExceptionUtility.forbidden(...)` when no
   workspace resolves.
4. Run the full backend suite — it exercises most routes with a valid token and
   will 403-fail any route missed in steps 1–3. Fix each until green.
5. Grep every controller for routes lacking a `workspaces/:workspaceUuid` prefix
   or a guard-resolvable `:uuid`, and confirm each is intentionally marked.

The test suite is the safety net, but step 5 (manual grep) is required because
untested global routes would otherwise only surface as production 403s.
