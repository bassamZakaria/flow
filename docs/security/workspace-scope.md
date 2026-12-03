# Workspace access

Every authenticated request passes through `WorkspaceScopeGuard`
(`api/src/apps/auth/workspace-scope.guard.ts`), which runs after the JWT guard.

## What the guard does

1. Collects every entity id the request names:
   - route params such as `:workspaceUuid`, `:projectUuid` and `:taskUuid`, plus a generic
     `:uuid` typed by the URL segment before it in the declared route pattern;
   - the top-level body fields listed in `BODY_FIELD_KINDS`;
   - the query `workspaceUuid`, `projectUuid` and `targetVersionUuid`.

   A dependency or relationship id resolves to both linked tasks. A saved view resolves
   through its project when it has one.
2. Rejects a named id that is not a UUID string with 400, and an id that does not exist with
   404. Both happen before any lookup runs.
3. Requires every id to belong to the same workspace (otherwise 403). The caller must be a
   member of it with the handler's minimum role and permission (otherwise 403).
4. Checks the domain allowlist of every project and space those ids belong to. Owners and
   admins bypass it. A hidden resource returns 404.
5. Denies with 403 a request that names no workspace, unless the route is marked
   `@UserScoped()`, `@SystemAdmin()`, `@SkipWorkspaceScope()` or `@Public()`.

A lookup error is not caught, so it fails the request instead of allowing it.

## Keeping it closed

`api/test/route-scope.int.spec.ts` enumerates every route of the running app and checks three
things:

- An outsider gets only 403 or 404 on every route, both when the request names another
  workspace's entities and when it names nothing.
- The list of exempt (`@UserScoped()` and similar) routes matches a reviewed snapshot.
- Every UUID field a request DTO accepts is either a guard anchor or on a reviewed list, with
  the reason it is safe.

Adding a route or a DTO field that the guard does not know fails this test.

## Known limits

- **HR is organisation-wide.** Any signed-in user can read the vacation calendar, who is out
  today, and another user's requests when the request names that user. Approval needs a
  system admin.
- **Nested ids are checked by services, not the guard.** This covers workflow draft
  phases, steps and connections, the `lifecycleSteps[]` of a new task, reorder lists, and
  bulk task ids. Each service resolves them only inside the entity the guard already
  checked. The reviewed list in `route-scope.int.spec.ts` records each one.
- **Domain allowlists do not filter every workspace-wide feed.** They apply to every route
  that names a project, space, task or one of their children, and to these lists: task list,
  search, preset counts, task detail (subtasks, parent, linked tasks), the workspace
  hierarchy, the activity feed, demo sessions, time entries, time reports, PR lookup and
  notifications. Standup, saved and ad-hoc reports
  (`POST /workspaces/:workspaceUuid/reports/run`) and the daily plan are not filtered yet.
  `api/test/route-scope.int.spec.ts` checks every read route for a hidden project's content,
  but only with the entities that test creates.
